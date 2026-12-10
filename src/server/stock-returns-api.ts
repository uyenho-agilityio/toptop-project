import 'server-only';

import { z } from 'zod';
import { resolveReturnInputSchema } from '@/schemas';
import type { WaitingReturn } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  listWaitingReturns,
  resolveReturn,
  StockReturnError,
} from './stock-returns';

// The returns awaiting receipt API (T-73). Each function runs for an account that has passed
// its route's permission check; it resolves the caller's Business and turns errors into HTTP
// responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StockReturnError)
      return json({ error: error.message }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The returns still waiting for receipt, for the page (Users read them, read-only).
export const loadWaitingReturns = (userId: string): Promise<WaitingReturn[]> =>
  withDb(async db =>
    listWaitingReturns(db, await invitationScopeFor(db, userId)),
  );

export const listStockReturnsRoute = (userId: string) =>
  answer(async () => json({ returns: await loadWaitingReturns(userId) }));

// The Admin's choice for one return (Admin only).
export const resolveStockReturnRoute = (
  userId: string,
  returnId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(returnId).success)
      return json({ error: 'Return not found' }, 404);
    const parsed = resolveReturnInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: parsed.error.issues[0]?.message }, 400);

    await withDb(async db =>
      resolveReturn(
        db,
        await invitationScopeFor(db, userId),
        returnId,
        parsed.data,
      ),
    );
    return json({ id: returnId, state: parsed.data.choice });
  });
