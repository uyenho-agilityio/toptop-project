import 'server-only';

import { and, asc, eq, sql } from 'drizzle-orm';
import {
  INVITATION_RATE_LIMIT,
  INVITATION_ROLE,
  INVITATION_STORED_STATUS,
  INVITATION_TOKEN_BYTES,
  INVITATION_TTL_DAYS,
} from '@/constants';
import type { BusinessScope, InvitationView } from '@/types';
import { invitationStatus } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { invitation, member, organization, rateLimit } from './database/tables';

const DAY_MS = 24 * 60 * 60 * 1000;

// A refused invitation request, with the HTTP status the API answers.
export class InvitationError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Context = BusinessContext;

// Only an Admin manages invitations (Q-AUTH-2: a User has no say in access).
const assertAdmin = async ({ tx, businessId, userId }: Context) => {
  const [row] = await tx
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.organizationId, businessId), eq(member.userId, userId)),
    )
    .limit(1);
  if (row?.role !== 'admin')
    throw new InvitationError(403, 'Only an Admin can manage invitations');
};

// The Business of an active member, as the scope for its invitation queries.
// Throws 403 when the account belongs to no active Business.
export const invitationScopeFor = async (
  db: TenantDatabase,
  userId: string,
): Promise<BusinessScope> => {
  const [row] = await db
    .select({ businessId: member.organizationId })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(and(eq(member.userId, userId), eq(organization.status, 'active')))
    .orderBy(asc(member.createdAt), asc(member.id))
    .limit(1);
  if (!row) throw new InvitationError(403, 'No Business for this account');
  return { businessId: row.businessId, userId };
};

// The invitation token is random and only its hash is stored (T-11).
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const createInvitationToken = () =>
  toBase64Url(crypto.getRandomValues(new Uint8Array(INVITATION_TOKEN_BYTES)));

// SHA-256 in hex. Web Crypto, so it runs on Cloudflare Workers and in tests.
export const hashToken = async (token: string) => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
};

// Adds one to a fixed-window counter in the shared `rate_limit` table (Q-SEC-4),
// one row per key, and returns the count. The window starts at its first request.
export const bumpCounter = async (
  tx: Context['tx'],
  key: string,
  now: Date,
  windowSeconds: number,
) => {
  const nowMs = now.getTime();
  const windowStart = nowMs - windowSeconds * 1000;
  const [row] = await tx
    .insert(rateLimit)
    .values({
      id: crypto.randomUUID(),
      key,
      count: 1,
      lastRequest: nowMs,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${windowStart} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} <= ${windowStart} then ${nowMs} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return row.count;
};

// Invitation creation: over the limit is 429, and the transaction rolls back on
// that error, so refused attempts are not counted (T-11).
const consumeInvitationQuota = async (
  tx: Context['tx'],
  key: string,
  now: Date,
) => {
  const count = await bumpCounter(tx, key, now, INVITATION_RATE_LIMIT.window);
  if (count > INVITATION_RATE_LIMIT.max)
    throw new InvitationError(
      429,
      'Too many invitations. Try again in an hour.',
    );
};

export type CreatedInvitation = {
  invitation: typeof invitation.$inferSelect;
  link: string;
};

// Creates an invitation for a User (T-11): an Admin only, rate limited, with a
// link the Admin copies. The invited person gets no modules (Q-AUTH-2).
export const createInvitation = (
  db: TenantDatabase,
  scope: BusinessScope,
  { email, appUrl, now }: { email: string; appUrl: string; now: Date },
): Promise<CreatedInvitation> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    await consumeInvitationQuota(
      context.tx,
      `invitation:create:${context.userId}`,
      now,
    );

    const token = createInvitationToken();
    const [row] = await context.tx
      .insert(invitation)
      .values({
        id: crypto.randomUUID(),
        organizationId: context.businessId,
        email,
        role: INVITATION_ROLE,
        status: INVITATION_STORED_STATUS.invited,
        expiresAt: new Date(now.getTime() + INVITATION_TTL_DAYS * DAY_MS),
        inviterId: context.userId,
        tokenHash: await hashToken(token),
      })
      .returning();

    await recordChange(context, {
      action: 'invitation.created',
      recordType: 'invitation',
      recordId: row.id,
      after: {
        email: row.email,
        role: row.role,
        expiresAt: row.expiresAt.toISOString(),
      },
    });

    return {
      invitation: row,
      link: `${appUrl.replace(/\/+$/, '')}/invite/${token}`,
    };
  });

const toView = (
  row: typeof invitation.$inferSelect,
  now: Date,
): InvitationView => ({
  id: row.id,
  email: row.email,
  status: invitationStatus(row, now),
  expiresAt: row.expiresAt.toISOString(),
});

// The invitations of the Business, oldest first, for an Admin.
export const listInvitations = (
  db: TenantDatabase,
  scope: BusinessScope,
  now: Date,
): Promise<InvitationView[]> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const rows = await context.tx
      .select()
      .from(invitation)
      .where(eq(invitation.organizationId, context.businessId))
      .orderBy(asc(invitation.createdAt));
    return rows.map(row => toView(row, now));
  });

// Revokes an invitation that is still pending (Q-AUTH-4). Another Business's
// invitation is reported as not found, so no id leaks across Businesses.
export const revokeInvitation = (
  db: TenantDatabase,
  scope: BusinessScope,
  invitationId: string,
  now: Date = new Date(),
): Promise<InvitationView> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const [row] = await context.tx
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.id, invitationId),
          eq(invitation.organizationId, context.businessId),
        ),
      )
      .limit(1);
    if (!row) throw new InvitationError(404, 'Invitation not found');
    if (row.status !== INVITATION_STORED_STATUS.invited)
      throw new InvitationError(
        409,
        'Only a pending invitation can be revoked',
      );

    await recordChange(context, {
      action: 'invitation.revoked',
      recordType: 'invitation',
      recordId: invitationId,
      before: { status: row.status },
      after: { status: INVITATION_STORED_STATUS.revoked },
    });

    const [updated] = await context.tx
      .update(invitation)
      .set({ status: INVITATION_STORED_STATUS.revoked })
      .where(
        and(
          eq(invitation.id, invitationId),
          eq(invitation.organizationId, context.businessId),
        ),
      )
      .returning();
    return toView(updated, now);
  });
