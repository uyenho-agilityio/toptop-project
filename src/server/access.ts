import 'server-only';

import { and, eq, gt } from 'drizzle-orm';
import { tables, type TenantDatabase } from './database';

const { invitation, member, user } = tables;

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
