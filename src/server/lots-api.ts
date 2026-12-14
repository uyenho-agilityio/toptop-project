import 'server-only';

import { z } from 'zod';
import { lotInputSchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { InvitationError, invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import { LotError, listLots, splitStockIntoLots } from './lots';

// The lot API (T-67). Each function runs for an account that has passed its route's
// permission check; it resolves the caller's Business, runs the service and turns its
// errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof LotError ||
      error instanceof ModuleAccessError ||
      error instanceof InvitationError
    )
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

const splitBodySchema = z.object({ lots: z.array(lotInputSchema) });

// Splits the stock on hand of one item into lots (Q-TRK-4): Admin only.
export const splitStockIntoLotsRoute = (
  userId: string,
  skuId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(skuId).success)
      return json({ error: 'Item not found' }, 404);
    const parsed = splitBodySchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: parsed.error.issues[0]?.message }, 400);

    const saved = await withDb(async db =>
      splitStockIntoLots(
        db,
        await invitationScopeFor(db, userId),
        skuId,
        parsed.data.lots,
      ),
    );
    return json(saved, 201);
  });

// The lots of one item with their balances, soonest expiry first (T-68). Reading is open to
// anyone with inventory access.
export const listLotsRoute = (userId: string, skuId: string) =>
  answer(async () => {
    if (!z.uuid().safeParse(skuId).success)
      return json({ error: 'Item not found' }, 404);
    const lots = await withDb(async db =>
      listLots(db, await invitationScopeFor(db, userId), skuId),
    );
    return json(lots);
  });
