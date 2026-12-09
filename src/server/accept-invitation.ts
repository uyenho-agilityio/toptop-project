import 'server-only';

import { and, eq, gt, sql } from 'drizzle-orm';
import {
  INVITATION_ACCEPT_RATE_LIMIT,
  INVITATION_DEFAULT_MODULE,
  INVITATION_ROLE,
  INVITATION_STORED_STATUS,
  MODULE_ACCESS_LEVEL,
} from '@/constants';
import type { TenantDatabase } from './database';
import {
  invitation,
  member,
  memberPermission,
  organization,
  user,
} from './database/tables';
import { bumpCounter, hashToken, InvitationError } from './invitations';

export type AcceptInput = {
  token: string;
  /** The signed-in account, from its Better Auth session. */
  userId: string;
  email: string;
  /** The client IP, for the per-IP rate limit. */
  ip: string;
  now: Date;
};

// Every attempt counts, in its own committed transaction, so a refused attempt
// still uses up the limit (10 per minute per IP, T-12). Over the limit: 429.
const countAttempt = async (db: TenantDatabase, ip: string, now: Date) => {
  const count = await db.transaction(tx =>
    bumpCounter(
      tx,
      `invitation:accept:${ip}`,
      now,
      INVITATION_ACCEPT_RATE_LIMIT.window,
    ),
  );
  if (count > INVITATION_ACCEPT_RATE_LIMIT.max)
    throw new InvitationError(
      429,
      'Too many attempts. Wait a minute and try again.',
    );
};

// Accepts an invitation (T-12, spec Q-AUTH-4, Q-AUTH-5, Q-AUTH-6). The invitee
// is not a member yet, so this is an auth-layer read and write (data model
// decision D-1), not a Business-scoped query: it reads `invitation` and
// `member` directly and returns only the Business id. The invitation is found
// by its token hash, and it must be pending, unexpired and in an active
// Business. The single-use update makes two accepts of one link race-safe.
export const acceptInvitation = async (
  db: TenantDatabase,
  { token, userId, email, ip, now }: AcceptInput,
): Promise<{ businessId: string }> => {
  await countAttempt(db, ip, now);
  const tokenHash = await hashToken(token);
  const normalizedEmail = email.toLowerCase();

  return db.transaction(async tx => {
    // Lock the account row, so two accepts by one account run one after the
    // other (Q-AUTH-6). Without the lock, both could pass the check below and
    // both insert a membership.
    const [account] = await tx
      .select({ status: user.status })
      .from(user)
      .where(eq(user.id, userId))
      .for('update');
    // A suspended account cannot join (T-125); 423 Locked, not the 403 of an email mismatch.
    if (account?.status !== 'active')
      throw new InvitationError(
        423,
        'This account is locked. Contact an Admin.',
      );

    const [existing] = await tx
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, userId))
      .limit(1);
    if (existing)
      throw new InvitationError(
        409,
        'Your account already belongs to a Business. Contact an Admin.',
      );

    const [found] = await tx
      .select({
        id: invitation.id,
        email: invitation.email,
        businessId: invitation.organizationId,
        role: invitation.role,
      })
      .from(invitation)
      .innerJoin(organization, eq(invitation.organizationId, organization.id))
      .where(
        and(
          eq(invitation.tokenHash, tokenHash),
          eq(invitation.status, INVITATION_STORED_STATUS.invited),
          gt(invitation.expiresAt, now),
          eq(organization.status, 'active'),
        ),
      )
      .limit(1);
    if (!found)
      throw new InvitationError(
        404,
        'This invitation link is not valid. Ask an Admin for a new one.',
      );
    if (found.email.toLowerCase() !== normalizedEmail)
      throw new InvitationError(
        403,
        'This invitation was sent to another email address. Sign in with the Google account that received it.',
      );

    const accepted = await tx
      .update(invitation)
      .set({ status: INVITATION_STORED_STATUS.accepted })
      .where(
        and(
          eq(invitation.id, found.id),
          eq(invitation.organizationId, found.businessId),
          eq(invitation.status, INVITATION_STORED_STATUS.invited),
        ),
      )
      .returning({ id: invitation.id });
    if (accepted.length === 0)
      throw new InvitationError(
        404,
        'This invitation link is not valid. Ask an Admin for a new one.',
      );

    // A new User gets Overview as View; an Admin grants the other modules later (Q-AUTH-2).
    // The invitation's role: a User (T-12), or the Admin of a new Business
    // (T-124). Only the single Admin role is allowed per Business (Q-AUTH-10).
    const memberId = crypto.randomUUID();
    await tx.insert(member).values({
      id: memberId,
      organizationId: found.businessId,
      userId,
      role: found.role ?? INVITATION_ROLE,
    });

    // The default module is granted as View, so the new member lands on a page
    // instead of an empty shell. Row security on member_permission needs the
    // Business set for this transaction first.
    await tx.execute(
      sql`select set_config('app.business_id', ${found.businessId}, true)`,
    );
    await tx.insert(memberPermission).values({
      businessId: found.businessId,
      memberId,
      moduleCode: INVITATION_DEFAULT_MODULE,
      levelCode: MODULE_ACCESS_LEVEL.view,
    });
    return { businessId: found.businessId };
  });
};
