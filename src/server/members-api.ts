import 'server-only';

import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { listMembers, removeMember } from './members';
import { ModuleAccessError } from './module-access';

// The member management API (T-18). Each function runs for an account that has
// already passed `withAccess`; it resolves the caller's Business, runs the
// Business-scoped service and turns its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The members of the caller's Business (Admin only).
export const loadMembers = (userId: string) =>
  withDb(async db =>
    withBusiness(db, await invitationScopeFor(db, userId), listMembers),
  );

export const listMembersRoute = (userId: string) =>
  answer(async () => json({ members: await loadMembers(userId) }));

// Removes one User of the caller's Business (Admin only).
export const removeMemberRoute = (userId: string, memberId: string) =>
  answer(async () => {
    await withDb(async db =>
      withBusiness(db, await invitationScopeFor(db, userId), context =>
        removeMember(context, memberId),
      ),
    );
    return new Response(null, { status: 204 });
  });
