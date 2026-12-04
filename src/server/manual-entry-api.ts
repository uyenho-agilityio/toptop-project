import 'server-only';

import { manualEntryInputSchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ManualEntryError, createManualEntry } from './manual-entry';
import { ModuleAccessError } from './module-access';
import { ShopError } from './shops';

// The manual entry API (T-40). Each function runs for an account that has passed
// `withAccess('admin')`; it resolves the caller's Business, runs the service and
// turns its errors into HTTP responses. A record is created, never changed.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof ManualEntryError ||
      error instanceof ModuleAccessError ||
      error instanceof ShopError
    )
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// Saves one manual entry (Admin only). The body is validated with the same schema
// as the form; a value the schema refuses answers 400 with each code and path.
export const createManualEntryRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = manualEntryInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        {
          error: 'Check the entry: a value is not valid',
          issues: parsed.error.issues.map(issue => ({
            path: issue.path.map(String).join('.'),
            code: issue.message,
          })),
        },
        400,
      );

    const saved = await withDb(async db =>
      createManualEntry(db, await invitationScopeFor(db, userId), parsed.data),
    );
    return json(saved, 201);
  });
