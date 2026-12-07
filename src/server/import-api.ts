import 'server-only';

import { importOrdersInputSchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ImportError, importTiktokOrders } from './import-orders';
import { ModuleAccessError } from './module-access';
import { ShopError } from './shops';

// The orders import API (T-37). The route runs for an account that has passed
// `withAccess('admin')`; this resolves the caller's Business, runs the service and
// turns its errors into HTTP responses. A refused file writes nothing.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ImportError)
      return json(
        { error: error.message, problems: error.problems },
        error.status,
      );
    if (error instanceof ModuleAccessError || error instanceof ShopError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// Imports one orders file into a shop (Admin only). A body the schema refuses answers
// 400 with each path and code; a file with a bad row answers 422 with every problem.
export const importOrdersRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = importOrdersInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        {
          error: 'Check the file: a value is not valid',
          issues: parsed.error.issues.map(issue => ({
            path: issue.path.map(String).join('.'),
            code: issue.message,
          })),
        },
        400,
      );

    const result = await withDb(async db =>
      importTiktokOrders(db, await invitationScopeFor(db, userId), parsed.data),
    );
    return json(result, 201);
  });
