import 'server-only';

import { z } from 'zod';
import { INVENTORY_PAGE_SIZE_DEFAULT } from '@/constants';
import { reportPagingSchema, resolveReturnInputSchema } from '@/schemas';
import type { PageRequest, WaitingReturnPage } from '@/types';
import { paginate } from '@/utils';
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
export const loadWaitingReturns = (
  userId: string,
  request: PageRequest,
): Promise<WaitingReturnPage> =>
  withDb(async db => {
    const all = await listWaitingReturns(
      db,
      await invitationScopeFor(db, userId),
    );
    const listed = paginate(all, request.page, request.pageSize);
    return { returns: listed.rows, paging: listed.paging };
  });

// The page asked for in the URL (`page`, `pageSize`); a bad value gives the first page.
export const listStockReturnsRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = reportPagingSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const paging = parsed.success
      ? parsed.data
      : { page: 1, pageSize: INVENTORY_PAGE_SIZE_DEFAULT };
    return json(await loadWaitingReturns(userId, paging));
  });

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
