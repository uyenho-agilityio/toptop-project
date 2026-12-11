import 'server-only';

import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import { readPayables } from './payables';

// The payables API (T-80). Runs for an account that has passed the route's permission check
// (the Suppliers module); it resolves the caller's Business and runs the service. A refusal
// from the service answers its status, so no figure is sent without the permission.

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The payables figures: still owed, due soon, overdue, each with its record count.
export const payablesRoute = async (userId: string): Promise<Response> => {
  try {
    const figures = await withDb(async db =>
      readPayables(db, await invitationScopeFor(db, userId)),
    );
    return Response.json(figures);
  } catch (error) {
    if (error instanceof ModuleAccessError)
      return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
};
