import 'server-only';

import { z } from 'zod';
import {
  manualMovementInputSchema,
  reverseMovementInputSchema,
} from '@/schemas';
import { displayStock } from '@/utils';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  listMovements,
  postManualMovement,
  reverseMovement,
  stockFor,
  StockMovementError,
} from './stock-movements';

// The stock movement API (T-72). Each function runs for an account that has passed its
// route's permission check; it resolves the caller's Business, runs the service and turns
// its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StockMovementError)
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

// The stock figure (shown and beyond stock) and the history of one item.
export const listStockMovementsRoute = (userId: string, skuId: string) =>
  answer(async () => {
    if (!z.uuid().safeParse(skuId).success)
      return json({ error: 'Item not found' }, 404);

    const page = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      const ledger = await stockFor(db, scope, skuId);
      const movements = await listMovements(db, scope, skuId);
      return { ...displayStock(ledger), movements };
    });
    return json(page);
  });

// Posts a movement entered by hand (Admin only). Input is checked before the service runs.
export const postStockMovementRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = manualMovementInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: parsed.error.issues[0]?.message }, 400);

    const saved = await withDb(async db =>
      postManualMovement(db, await invitationScopeFor(db, userId), parsed.data),
    );
    return json(saved, 201);
  });

// Reverses one posted line with an opposite line (Admin only).
export const reverseStockMovementRoute = (
  userId: string,
  movementId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(movementId).success)
      return json({ error: 'Movement not found' }, 404);
    const parsed = reverseMovementInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: parsed.error.issues[0]?.message }, 400);

    const reversal = await withDb(async db =>
      reverseMovement(
        db,
        await invitationScopeFor(db, userId),
        movementId,
        parsed.data,
      ),
    );
    return json(reversal, 201);
  });
