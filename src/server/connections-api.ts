import 'server-only';

import { SHOPS_PATH, type ConnectionNotice } from '@/constants';
import {
  authorizationCallbackSchema,
  chooseShopInputSchema,
  shopIdSchema,
} from '@/schemas';
import type { ServerEnv } from '@/types';
import { adapterFor } from './platform';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import {
  ConnectionError,
  chooseConnectionShop,
  completeAuthorization,
  disconnectShop,
  limitCallbackAttempt,
  listConnectionIssues,
  refreshDueConnections,
  startAuthorization,
  type CallbackOutcome,
  type ConnectionDeps,
} from './connections';
import { invitationScopeFor } from './invitations';
import { isJobAuthorized } from './jobs';
import { ModuleAccessError } from './module-access';
import { ShopError } from './shops';

// The platform connection API (T-31A). Each function runs for an account that has
// already passed `withAccess('admin')` (the callback and the start route) or the
// job's bearer check. It resolves the caller's Business, runs the Business-scoped
// service and turns the errors into HTTP answers. The platform shop comes from the
// stored state, never from the query string (spec OAuth rules).

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof ConnectionError ||
      error instanceof ShopError ||
      error instanceof ModuleAccessError
    )
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The names of the shops with a connection issue, for the Admin's notice (T-36).
// The layout calls it only for an Admin; the service checks the role again.
export const loadConnectionIssueShopsForUser = (userId: string) =>
  withDb(async db =>
    listConnectionIssues(db, await invitationScopeFor(db, userId)),
  );

// The adapters and the token key of this deployment (Q-CON-1, Q-CON-3).
export const connectionDepsFor = (env: ServerEnv): ConnectionDeps => ({
  adapterFor: platform =>
    adapterFor(platform, env.PLATFORM_CONNECTION_MODE ?? 'off'),
  tokenKey: env.PLATFORM_TOKEN_KEY ?? null,
  now: () => new Date(),
});

const noticeOf = (outcome: CallbackOutcome['outcome']): ConnectionNotice => {
  if (outcome === 'connected') return 'connected';
  return outcome;
};

const redirectToShops = (
  notice: ConnectionNotice,
  shopId: string | null,
): Response => {
  const env = getServerEnv();
  const query = new URLSearchParams({ connection: notice });
  if (shopId !== null) query.set('shop', shopId);
  return Response.redirect(
    new URL(`${SHOPS_PATH}?${query.toString()}`, env.BETTER_AUTH_URL),
    302,
  );
};

// Starts a connection: redirects the Admin to the platform's authorization page.
export const startConnectionRoute = (userId: string, shopId: string) =>
  answer(async () => {
    if (!shopIdSchema.safeParse(shopId).success)
      return json({ error: 'Shop not found' }, 404);
    const env = getServerEnv();
    const url = await withDb(async db =>
      startAuthorization(
        db,
        await invitationScopeFor(db, userId),
        shopId,
        connectionDepsFor(env),
      ),
    );
    return Response.redirect(new URL(url, env.BETTER_AUTH_URL), 302);
  });

// The callback of the platform (or the mock page). Every outcome, including a
// refused or expired state, returns the Admin to the Shops page with a notice.
export const authorizationCallbackRoute = (userId: string, request: Request) =>
  answer(() =>
    withDb(async db => {
      const parsed = authorizationCallbackSchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!parsed.success) return redirectToShops('expired', null);

      try {
        const outcome = await completeAuthorization(
          db,
          await invitationScopeFor(db, userId),
          parsed.data,
          connectionDepsFor(getServerEnv()),
        );
        return redirectToShops(noticeOf(outcome.outcome), outcome.shopId);
      } catch (error) {
        if (error instanceof ConnectionError && error.status === 400)
          return redirectToShops('expired', null);
        if (error instanceof ConnectionError || error instanceof ShopError)
          return redirectToShops('failed', null);
        if (error instanceof ModuleAccessError)
          return json({ error: error.message }, error.status);
        throw error;
      }
    }),
  );

// The callback limit (20 per minute per IP, spec Security baseline). It runs before
// sign-in, so unauthenticated callbacks count too. A refused callback gets the 429
// answer; a callback under the limit gets null and goes on to the Admin check.
export const refuseOverCallbackLimit = async (
  db: TenantDatabase,
  request: Request,
  now: Date,
): Promise<Response | null> => {
  try {
    await limitCallbackAttempt(
      db,
      request.headers.get('cf-connecting-ip') ?? 'unknown',
      now,
    );
    return null;
  } catch (error) {
    if (error instanceof ConnectionError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

// The route-level form of the callback limit, used in front of the Admin guard.
export const callbackLimitRoute = (request: Request) =>
  withDb(db => refuseOverCallbackLimit(db, request, new Date()));

// The Admin picks one platform shop of a returned list (Q-CON-5).
export const chooseConnectionRoute = (
  userId: string,
  shopId: string,
  request: Request,
) =>
  answer(async () => {
    if (!shopIdSchema.safeParse(shopId).success)
      return json({ error: 'Shop not found' }, 404);
    const parsed = chooseShopInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Pick one shop from the list' }, 400);

    const view = await withDb(async db =>
      chooseConnectionShop(
        db,
        await invitationScopeFor(db, userId),
        shopId,
        parsed.data,
        connectionDepsFor(getServerEnv()),
      ),
    );
    return json(view);
  });

// Disconnects a shop (Q-CON-8).
export const disconnectConnectionRoute = (userId: string, shopId: string) =>
  answer(async () => {
    if (!shopIdSchema.safeParse(shopId).success)
      return json({ error: 'Shop not found' }, 404);
    const view = await withDb(async db =>
      disconnectShop(
        db,
        await invitationScopeFor(db, userId),
        shopId,
        connectionDepsFor(getServerEnv()),
      ),
    );
    return json(view);
  });

// The refresh job (Q-CON-2). Off (404) unless PLATFORM_JOB_SECRET is set.
export const refreshConnectionsJobRoute = (request: Request) => {
  const env = getServerEnv();
  if (env.PLATFORM_JOB_SECRET === undefined)
    return json({ error: 'Not found' }, 404);
  if (
    !isJobAuthorized(
      request.headers.get('authorization'),
      env.PLATFORM_JOB_SECRET,
    )
  )
    return json({ error: 'Unauthorized' }, 401);
  return withDb(async db =>
    json(await refreshDueConnections(db, connectionDepsFor(env))),
  );
};
