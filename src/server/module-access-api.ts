import 'server-only';

import { moduleAccessInputSchema } from '@/schemas';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  getMemberModules,
  ModuleAccessError,
  setModuleAccess,
} from './module-access';

// The module access API (T-13). Each function runs for an account that has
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

// The modules of one member of the caller's Business (Admin only).
export const getMemberAccessRoute = (userId: string, memberId: string) =>
  answer(async () => {
    const access = await withDb(async db =>
      withBusiness(db, await invitationScopeFor(db, userId), context =>
        getMemberModules(context, memberId),
      ),
    );
    return json(access);
  });

// Grants View on a module, or sets No Access, for one User (Admin only).
export const setMemberAccessRoute = (
  userId: string,
  memberId: string,
  request: Request,
) =>
  answer(async () => {
    const parsed = moduleAccessInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Choose a module and View or No Access' }, 400);

    const access = await withDb(async db =>
      setModuleAccess(db, await invitationScopeFor(db, userId), {
        memberId,
        ...parsed.data,
      }),
    );
    return json(access);
  });
