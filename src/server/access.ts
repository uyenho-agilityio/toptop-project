import 'server-only';

import { and, eq, gt } from 'drizzle-orm';
import { tables, type TenantDatabase } from './database';

const { invitation, member, organization, user } = tables;

// Invite-only sign-in (spec Q-AUTH-1): a Google account may sign in only when
// its email has a pending, unexpired invitation or it is already a member of a
// Business. This runs before any Business is chosen, so it reads the auth
// tables `invitation` and `member` directly (no tenant RLS, decision D-1) and
// returns only a yes or no, never their rows.
export const isSignIn = async (
  db: TenantDatabase,
  email: string,
): Promise<boolean> => {
  // Better Auth stores user and invitation emails in lowercase.
  const normalized = email.toLowerCase();
  const invited = await db
    .select({ id: invitation.id })
    .from(invitation)
    .where(
      and(
        eq(invitation.email, normalized),
        eq(invitation.status, 'pending'),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (invited.length > 0) return true;

  const membership = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(user.email, normalized))
    .limit(1);
  return membership.length > 0;
};

// The Business of a pending, unexpired invitation for an email, or `null`. It
// tells a signed-in person with no Business yet that an Admin has invited them,
// so the no-access page can say to accept the invitation. Only the Business
// name leaves this function, never the invitation row.
export const pendingInvitationFor = async (
  db: TenantDatabase,
  email: string,
  now: Date,
): Promise<{ businessName: string } | null> => {
  const [row] = await db
    .select({ businessName: organization.name })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .where(
      and(
        eq(invitation.email, email.toLowerCase()),
        eq(invitation.status, 'pending'),
        gt(invitation.expiresAt, now),
      ),
    )
    .limit(1);
  return row ? { businessName: row.businessName } : null;
};

// Whether an account is active (T-125). The System Admin has no membership, so
// the guard checks their account status with this instead of `hasAccess`.
export const isAccountActive = async (
  db: TenantDatabase,
  userId: string,
): Promise<boolean> => {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, userId), eq(user.status, 'active')))
    .limit(1);
  return rows.length > 0;
};

// Whether a signed-in account may use the app (T-10): the account is active
// and it is a member of an active Business. A removed member, a suspended
// account or a member of a suspended Business gets `false` and sees the
// no-access page (Q-AUTH-7, Q-SYS-2). Like `isSignIn`, it reads the auth
// tables directly and returns only a yes or no.
export const hasAccess = async (
  db: TenantDatabase,
  userId: string,
): Promise<boolean> => {
  const rows = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      and(
        eq(member.userId, userId),
        eq(user.status, 'active'),
        eq(organization.status, 'active'),
      ),
    )
    .limit(1);
  return rows.length > 0;
};
