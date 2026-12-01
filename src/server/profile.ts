import 'server-only';

import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import type { Profile, WorkspaceRole } from '@/types';
import { createAuth } from './auth';
import { createDb, tables, type TenantDatabase } from './database';
import { getServerEnv } from './env';

const { member, organization, user } = tables;

type Auth = ReturnType<typeof createAuth>;

// The profile of an account that may use the app (T-19): name and email, its
// role and its Business. `null` when the account has no access, the same rule
// as `hasAccess`. Reads the auth tables directly and returns only these four
// fields.
export const getProfile = async (
  db: TenantDatabase,
  userId: string,
): Promise<Profile | null> => {
  const [row] = await db
    .select({
      name: user.name,
      email: user.email,
      role: member.role,
      businessName: organization.name,
    })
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
  // `member_role_check` allows only the two workspace roles.
  return row ? { ...row, role: row.role as WorkspaceRole } : null;
};

// The profile of the person signed in on a request, or `null`.
export const createProfileLookup =
  (db: TenantDatabase, auth: Auth) =>
  async (requestHeaders: Headers): Promise<Profile | null> => {
    const session = await auth.api.getSession({ headers: requestHeaders });
    return session ? getProfile(db, session.user.id) : null;
  };

// The profile for the current request. Reading the headers first keeps the
// page dynamic, so the server env is not needed at build time.
export const getCurrentProfile = async () => {
  const requestHeaders = await headers();
  const env = getServerEnv();
  const db = createDb(env.DATABASE_URL);
  return createProfileLookup(db, createAuth(db, env))(requestHeaders);
};
