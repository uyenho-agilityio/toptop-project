import 'server-only';

import { and, desc, eq, inArray, isNotNull, isNull, gt } from 'drizzle-orm';
import {
  AUTHORIZATION_STATE_TTL_MS,
  CONNECTION_CALLBACK_RATE_LIMIT,
  CONNECTION_START_RATE_LIMIT,
  type ShopPlatformCode,
} from '@/constants';
import type { AuthorizationCallback, ChooseShopInput } from '@/schemas';
import type {
  BusinessScope,
  PlatformShopChoice,
  RefreshSummary,
  ShopView,
} from '@/types';
import {
  isAuthorizationExpired,
  isRefreshDue,
  platformShopsToOffer,
} from '@/utils';
import {
  isUniqueViolation,
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { bumpCounter } from './invitations';
import {
  member,
  organization,
  platformAuthState,
  platformConnection,
  shop,
} from './database/tables';
import { assertAdmin } from './module-access';
import {
  decryptToken,
  createAuthorizationState,
  encryptToken,
  hashAuthorizationState,
} from './secrets';
import {
  PlatformError,
  type PlatformAdapter,
  type PlatformTokens,
} from './platform';
import { findShop } from './shops';
import { shopViewFor } from './shop-view';

// Platform connections (T-31A, spec m2-shops-connections, Q-CON-1 to Q-CON-8).
// Authorization only: connecting, choosing a platform shop, disconnecting and
// reconnecting, and the refresh of tokens before they expire. No platform data
// API is called here (M9). Every function runs inside `withBusiness`.

// A refused connection request, with the HTTP status the API answers.
export class ConnectionError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const LINK_EXPIRED_MESSAGE = 'The connection link expired; try again';
const NOT_AVAILABLE_MESSAGE = 'Connecting this shop is not available yet';
const TAKEN_MESSAGE = 'This platform shop is already connected to another shop';
const DIFFERENT_MESSAGE =
  'this is a different shop: disconnect first, then connect';

// What the platform adapters and the token key are, injected so tests can run
// the flow without a network or a real key (Q-CON-1, Q-CON-3).
export type ConnectionDeps = {
  adapterFor: (platform: ShopPlatformCode) => PlatformAdapter | null;
  tokenKey: string | null;
  now: () => Date;
};

// How an authorization returned to the app ended. `different` and `taken` are
// refused (Q-CON-7, Q-CON-4); `choose` waits for the Admin's pick (Q-CON-5).
export type CallbackOutcome = {
  outcome:
    'connected' | 'choose' | 'cancelled' | 'failed' | 'different' | 'taken';
  shopId: string;
};

type Context = BusinessContext;
type ConnectionRow = typeof platformConnection.$inferSelect;
type ShopRow = typeof shop.$inferSelect;
type StoredTokens = Omit<
  PlatformTokens,
  'accessTokenExpiresAt' | 'refreshTokenExpiresAt'
> & {
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
};

const requireKey = (deps: ConnectionDeps): string => {
  if (!deps.tokenKey) throw new ConnectionError(503, NOT_AVAILABLE_MESSAGE);
  return deps.tokenKey;
};

const serializeTokens = (tokens: PlatformTokens): string => {
  const stored: StoredTokens = {
    ...tokens,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt.toISOString(),
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt.toISOString(),
  };
  return JSON.stringify(stored);
};

const deserializeTokens = (text: string): PlatformTokens => {
  const stored = JSON.parse(text) as StoredTokens;
  return {
    ...stored,
    accessTokenExpiresAt: new Date(stored.accessTokenExpiresAt),
    refreshTokenExpiresAt: new Date(stored.refreshTokenExpiresAt),
  };
};

// The platform shop a reconnect must return. A disconnected shop has none: after
// a disconnect any platform shop can be connected (Q-CON-7).
const previousShopOf = (connection: ConnectionRow | undefined) =>
  connection && connection.status !== 'disconnected'
    ? connection.externalShopId
    : null;

const findConnection = async (
  { tx, businessId }: Context,
  shopId: string,
): Promise<ConnectionRow | undefined> => {
  const [row] = await tx
    .select()
    .from(platformConnection)
    .where(
      and(
        eq(platformConnection.businessId, businessId),
        eq(platformConnection.shopId, shopId),
      ),
    )
    .limit(1);
  return row;
};

const reasonOf = (error: unknown): string =>
  error instanceof PlatformError ? error.kind : 'unknown';

// Marks the state used. The update only matches an unused, unexpired state of
// this Admin in this Business, so a reused, expired or foreign state matches nothing.
const consumeState = async (
  { tx, businessId, userId }: Context,
  state: string,
  now: Date,
): Promise<{ id: string; shopId: string }> => {
  const [row] = await tx
    .update(platformAuthState)
    .set({ usedAt: now })
    .where(
      and(
        eq(platformAuthState.businessId, businessId),
        eq(platformAuthState.userId, userId),
        eq(platformAuthState.stateHash, await hashAuthorizationState(state)),
        isNull(platformAuthState.usedAt),
        gt(platformAuthState.expiresAt, now),
      ),
    )
    .returning({ id: platformAuthState.id, shopId: platformAuthState.shopId });
  if (!row) throw new ConnectionError(400, LINK_EXPIRED_MESSAGE);
  return row;
};

// Saves a connection as `connected` with its encrypted tokens. A unique violation
// (the platform shop is connected elsewhere, Q-CON-4) is answered as `taken`
// without naming the other Business; a savepoint keeps the transaction usable.
const connectShop = async (
  context: Context,
  row: ShopRow,
  existing: ConnectionRow | undefined,
  chosen: PlatformShopChoice,
  tokens: PlatformTokens,
  deps: ConnectionDeps,
): Promise<CallbackOutcome> => {
  const key = requireKey(deps);
  const now = deps.now();
  const values = {
    status: 'connected',
    externalShopId: chosen.externalShopId,
    externalShopName: chosen.externalShopName,
    accessTokenEncrypted: await encryptToken(tokens.accessToken, key),
    refreshTokenEncrypted: await encryptToken(tokens.refreshToken, key),
    tokenExpiresAt: tokens.accessTokenExpiresAt,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
    scopes: tokens.scopes,
    connectedAt: now,
    disconnectedAt: null,
    lastError: null,
    lastErrorAt: null,
  };

  try {
    const [saved] = await context.tx.transaction(tx =>
      existing
        ? tx
            .update(platformConnection)
            .set(values)
            .where(eq(platformConnection.id, existing.id))
            .returning()
        : tx
            .insert(platformConnection)
            .values({
              ...values,
              businessId: context.businessId,
              shopId: row.id,
              platformCode: row.platformCode,
            })
            .returning(),
    );

    await recordChange(context, {
      action: existing ? 'connection.reconnected' : 'connection.connected',
      recordType: 'connection',
      recordId: saved.id,
      before: existing ? { status: existing.status } : null,
      after: {
        status: 'connected',
        externalShopId: chosen.externalShopId,
        externalShopName: chosen.externalShopName,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { outcome: 'taken', shopId: row.id };
    throw error;
  }
  return { outcome: 'connected', shopId: row.id };
};

// Starts are limited to 10 per hour per Admin (spec, Security baseline). The
// count runs in the Business transaction, so a refused start rolls its count back
// and the limit stays at 10; over the limit the answer is 429.
const consumeStartQuota = async (
  context: Context,
  now: Date,
): Promise<void> => {
  const count = await bumpCounter(
    context.tx,
    `connection:start:${context.userId}`,
    now,
    CONNECTION_START_RATE_LIMIT.window,
  );
  if (count > CONNECTION_START_RATE_LIMIT.max)
    throw new ConnectionError(
      429,
      'Too many connection requests. Try again later.',
    );
};

// Counts one OAuth callback for an IP (20 per minute, spec Security baseline). It
// commits in its own transaction, so a refused callback still uses up the limit.
export const limitCallbackAttempt = async (
  db: TenantDatabase,
  ip: string,
  now: Date,
): Promise<void> => {
  const count = await db.transaction(tx =>
    bumpCounter(
      tx,
      `connection:callback:${ip}`,
      now,
      CONNECTION_CALLBACK_RATE_LIMIT.window,
    ),
  );
  if (count > CONNECTION_CALLBACK_RATE_LIMIT.max)
    throw new ConnectionError(
      429,
      'Too many callbacks. Wait a minute and try again.',
    );
};

// Starts an authorization for one shop (Admin only). It returns the address of
// the platform's authorization page, carrying a new single-use state (Q-CON-1).
export const startAuthorization = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
  deps: ConnectionDeps,
): Promise<string> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    await consumeStartQuota(context, deps.now());
    const row = await findShop(context, shopId);
    if (row.status !== 'active')
      throw new ConnectionError(409, 'Activate the shop before connecting it');

    const adapter = deps.adapterFor(row.platformCode as ShopPlatformCode);
    if (!adapter || !deps.tokenKey)
      throw new ConnectionError(503, NOT_AVAILABLE_MESSAGE);

    const existing = await findConnection(context, row.id);
    if (existing?.status === 'connected')
      throw new ConnectionError(
        409,
        'This shop is already connected; disconnect it first',
      );

    const state = createAuthorizationState();
    await context.tx.insert(platformAuthState).values({
      businessId: context.businessId,
      shopId: row.id,
      userId: context.userId,
      stateHash: await hashAuthorizationState(state),
      expiresAt: new Date(deps.now().getTime() + AUTHORIZATION_STATE_TTL_MS),
    });
    return adapter.authorizeUrl(state);
  });

// Handles the callback of an authorization (Admin only): checks the state, then
// exchanges the code for tokens and connects the shop (or waits for the pick).
export const completeAuthorization = (
  db: TenantDatabase,
  scope: BusinessScope,
  callback: AuthorizationCallback,
  deps: ConnectionDeps,
): Promise<CallbackOutcome> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const now = deps.now();
    const consumed = await consumeState(context, callback.state, now);
    const row = await findShop(context, consumed.shopId);

    if (callback.error !== undefined)
      return { outcome: 'cancelled', shopId: row.id };

    const adapter = deps.adapterFor(row.platformCode as ShopPlatformCode);
    if (
      !adapter ||
      !deps.tokenKey ||
      callback.code === undefined ||
      row.status !== 'active'
    )
      return { outcome: 'failed', shopId: row.id };

    let authorization: Awaited<ReturnType<PlatformAdapter['exchangeCode']>>;
    try {
      authorization = await adapter.exchangeCode(callback.code, now);
    } catch (error) {
      if (error instanceof PlatformError)
        return { outcome: 'failed', shopId: row.id };
      throw error;
    }
    if (authorization.shops.length === 0)
      return { outcome: 'failed', shopId: row.id };

    const existing = await findConnection(context, row.id);
    const offered = platformShopsToOffer(
      previousShopOf(existing),
      authorization.shops,
    );
    if (offered.length === 0) return { outcome: 'different', shopId: row.id };

    if (offered.length > 1) {
      await context.tx
        .update(platformAuthState)
        .set({
          pendingShops: offered,
          pendingTokensEncrypted: await encryptToken(
            serializeTokens(authorization.tokens),
            requireKey(deps),
          ),
          expiresAt: new Date(now.getTime() + AUTHORIZATION_STATE_TTL_MS),
        })
        .where(eq(platformAuthState.id, consumed.id));
      return { outcome: 'choose', shopId: row.id };
    }

    return connectShop(
      context,
      row,
      existing,
      offered[0],
      authorization.tokens,
      deps,
    );
  });

// The Admin picks one of the platform shops of a returned list (Q-CON-5). The
// choice is single-use and expires with its window.
export const chooseConnectionShop = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
  input: ChooseShopInput,
  deps: ConnectionDeps,
): Promise<ShopView> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const row = await findShop(context, shopId);
    const now = deps.now();

    const pendings = await context.tx
      .select()
      .from(platformAuthState)
      .where(
        and(
          eq(platformAuthState.businessId, context.businessId),
          eq(platformAuthState.shopId, row.id),
          eq(platformAuthState.userId, context.userId),
          isNotNull(platformAuthState.pendingTokensEncrypted),
        ),
      )
      .orderBy(desc(platformAuthState.createdAt));
    const pending = pendings.find(
      item => !isAuthorizationExpired(item.expiresAt, now),
    );
    if (!pending)
      throw new ConnectionError(
        404,
        'This choice expired; connect the shop again',
      );

    const chosen = (pending.pendingShops ?? []).find(
      item => item.externalShopId === input.externalShopId,
    );
    if (!chosen)
      throw new ConnectionError(400, 'Pick one of the shops offered');

    const tokens = deserializeTokens(
      await decryptToken(
        pending.pendingTokensEncrypted ?? '',
        requireKey(deps),
      ),
    );
    const existing = await findConnection(context, row.id);
    if (platformShopsToOffer(previousShopOf(existing), [chosen]).length === 0)
      throw new ConnectionError(409, DIFFERENT_MESSAGE);

    const outcome = await connectShop(
      context,
      row,
      existing,
      chosen,
      tokens,
      deps,
    );
    if (outcome.outcome === 'taken')
      throw new ConnectionError(409, TAKEN_MESSAGE);

    await context.tx
      .update(platformAuthState)
      .set({ pendingShops: null, pendingTokensEncrypted: null })
      .where(eq(platformAuthState.id, pending.id));
    return shopViewFor(context, await findShop(context, row.id));
  });

// Disconnects a shop (Admin only, Q-CON-8). The platform is asked to revoke the
// token on a best-effort basis: a failure is logged without the token, and the
// local disconnect still happens. The row and the platform shop id stay.
export const disconnectShop = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
  deps: ConnectionDeps,
): Promise<ShopView> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const row = await findShop(context, shopId);
    const existing = await findConnection(context, row.id);
    if (!existing || existing.status === 'disconnected')
      throw new ConnectionError(
        404,
        'This shop has no connection to disconnect',
      );

    const adapter = deps.adapterFor(row.platformCode as ShopPlatformCode);
    if (adapter && deps.tokenKey && existing.refreshTokenEncrypted) {
      try {
        await adapter.revoke(
          await decryptToken(existing.refreshTokenEncrypted, deps.tokenKey),
        );
      } catch (error) {
        console.error(
          `Platform revoke failed for connection ${existing.id}: ${reasonOf(error)}`,
        );
      }
    }

    await context.tx
      .update(platformConnection)
      .set({
        status: 'disconnected',
        accessTokenEncrypted: null,
        refreshTokenEncrypted: null,
        tokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        disconnectedAt: deps.now(),
        lastError: null,
        lastErrorAt: null,
      })
      .where(eq(platformConnection.id, existing.id));

    await recordChange(context, {
      action: 'connection.disconnected',
      recordType: 'connection',
      recordId: existing.id,
      before: { status: existing.status },
      after: { status: 'disconnected' },
    });
    return shopViewFor(context, await findShop(context, row.id));
  });

// The names of the active shops whose connection is expired or in error, for the
// Admin's notice on every Business page (T-36, spec Q-CON-6). Admin only; an
// inactive shop is left out, since it leaves every number (Q-SHOP-2).
export const listConnectionIssues = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<string[]> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const rows = await context.tx
      .select({ name: shop.name })
      .from(platformConnection)
      .innerJoin(
        shop,
        and(
          eq(shop.id, platformConnection.shopId),
          eq(shop.businessId, platformConnection.businessId),
        ),
      )
      .where(
        and(
          eq(platformConnection.businessId, context.businessId),
          eq(shop.status, 'active'),
          inArray(platformConnection.status, ['expired', 'error']),
        ),
      )
      .orderBy(shop.name);
    return rows.map(row => row.name);
  });

// Marks a connection expired or in error, with its short cause (Q-CON-2, spec).
const markConnection = async (
  context: Context,
  connection: ConnectionRow,
  status: 'expired' | 'error',
  cause: string,
  now: Date,
): Promise<void> => {
  await context.tx
    .update(platformConnection)
    .set({ status, lastError: cause, lastErrorAt: now })
    .where(eq(platformConnection.id, connection.id));
  await recordChange(context, {
    action: `connection.${status}`,
    recordType: 'connection',
    recordId: connection.id,
    before: { status: connection.status },
    after: { status, lastError: cause },
  });
};

// Renews one token. Returns what happened, for the job's summary.
const renewConnection = async (
  context: Context,
  connection: ConnectionRow,
  adapter: PlatformAdapter,
  deps: ConnectionDeps,
): Promise<'refreshed' | 'expired' | 'failed'> => {
  const now = deps.now();
  const key = requireKey(deps);
  if (
    connection.refreshTokenExpiresAt &&
    connection.refreshTokenExpiresAt <= now
  ) {
    await markConnection(
      context,
      connection,
      'expired',
      'authorization_ended',
      now,
    );
    return 'expired';
  }

  let refreshToken: string;
  try {
    refreshToken = await decryptToken(
      connection.refreshTokenEncrypted ?? '',
      key,
    );
  } catch {
    await markConnection(
      context,
      connection,
      'expired',
      'token_unreadable',
      now,
    );
    return 'expired';
  }

  try {
    const tokens = await adapter.refresh(refreshToken, now);
    await context.tx
      .update(platformConnection)
      .set({
        status: 'connected',
        accessTokenEncrypted: await encryptToken(tokens.accessToken, key),
        refreshTokenEncrypted: await encryptToken(tokens.refreshToken, key),
        tokenExpiresAt: tokens.accessTokenExpiresAt,
        refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
        scopes: tokens.scopes,
        lastError: null,
        lastErrorAt: null,
      })
      .where(eq(platformConnection.id, connection.id));
    await recordChange(context, {
      action: 'connection.refreshed',
      recordType: 'connection',
      recordId: connection.id,
      before: { status: connection.status },
      after: { status: 'connected' },
    });
    return 'refreshed';
  } catch (error) {
    const kind = error instanceof PlatformError ? error.kind : 'unavailable';
    if (kind === 'refresh_expired') {
      await markConnection(
        context,
        connection,
        'expired',
        'authorization_ended',
        now,
      );
      return 'expired';
    }
    const cause = kind === 'refused' ? 'renewal_refused' : 'renewal_failed';
    await markConnection(context, connection, 'error', cause, now);
    return 'failed';
  }
};

// Renews the tokens of one Business that expire within the window (Q-CON-2), and
// retries every connection in error. An inactive shop is left alone.
const renewBusiness = async (
  context: Context,
  deps: ConnectionDeps,
): Promise<RefreshSummary> => {
  const now = deps.now();
  const summary: RefreshSummary = {
    checked: 0,
    refreshed: 0,
    expired: 0,
    failed: 0,
  };
  const rows = await context.tx
    .select({
      connection: platformConnection,
      platformCode: shop.platformCode,
    })
    .from(platformConnection)
    .innerJoin(
      shop,
      and(
        eq(shop.id, platformConnection.shopId),
        eq(shop.businessId, platformConnection.businessId),
      ),
    )
    .where(
      and(
        eq(platformConnection.businessId, context.businessId),
        eq(shop.status, 'active'),
        inArray(platformConnection.status, ['connected', 'error']),
      ),
    );
  summary.checked = rows.length;

  for (const { connection, platformCode } of rows) {
    if (
      connection.status !== 'error' &&
      !isRefreshDue(connection.tokenExpiresAt, now)
    )
      continue;
    const adapter = deps.adapterFor(platformCode as ShopPlatformCode);
    if (!adapter) continue;
    const result = await renewConnection(context, connection, adapter, deps);
    if (result === 'refreshed') summary.refreshed += 1;
    if (result === 'expired') summary.expired += 1;
    if (result === 'failed') summary.failed += 1;
  }
  return summary;
};

// The one audited cross-Business read of the refresh job (the user's choice,
// PR #98). The job has no Business of its own, so it must first find every active
// Business with its active Admin before it can open each one through
// `withBusiness`. This query reads `organization` and `member` directly, outside
// the helper, and returns only ids: the Business id and the Admin's user id. It
// is the only unscoped query on the job's path; everything after it goes through
// `withBusiness`. A User is never returned, because the job runs as the Admin.
export const listDueRefreshTargets = (
  db: TenantDatabase,
): Promise<{ businessId: string; userId: string }[]> =>
  db
    .select({ businessId: organization.id, userId: member.userId })
    .from(organization)
    .innerJoin(
      member,
      and(eq(member.organizationId, organization.id), eq(member.role, 'admin')),
    )
    .where(eq(organization.status, 'active'));

// The refresh job (spec Q-CON-2): every Business with an active Admin, each run
// through the Business-scoped helper as that Admin. A Business that fails is
// logged and the others still run. Without a token key nothing is renewed.
export const refreshDueConnections = async (
  db: TenantDatabase,
  deps: ConnectionDeps,
): Promise<RefreshSummary> => {
  const total: RefreshSummary = {
    checked: 0,
    refreshed: 0,
    expired: 0,
    failed: 0,
  };
  if (!deps.tokenKey) return total;

  const admins = await listDueRefreshTargets(db);

  for (const admin of admins) {
    try {
      const summary = await withBusiness(
        db,
        { businessId: admin.businessId, userId: admin.userId },
        context => renewBusiness(context, deps),
      );
      total.checked += summary.checked;
      total.refreshed += summary.refreshed;
      total.expired += summary.expired;
      total.failed += summary.failed;
    } catch (error) {
      console.error(
        `Connection refresh skipped a Business: ${error instanceof Error ? error.name : 'unknown'}`,
      );
    }
  }
  return total;
};
