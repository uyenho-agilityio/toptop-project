import 'server-only';

import { z } from 'zod';
import { reorderWindowInputSchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { InventoryItemError } from './inventory-items';
import { ModuleAccessError } from './module-access';
import {
  getReorderPoint,
  getReorderWindow,
  setReorderWindow,
} from './reorder-point';

// The reorder point API (T-69). Each function runs for an account that has passed its
// route's permission check; it resolves the caller's Business, runs the service and turns
// its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InventoryItemError)
      return json({ error: error.message, reason: error.reason }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The reorder point of one item, with the Business's window (T-69). An id that is not a
// UUID is not an item.
export const getReorderPointRoute = (userId: string, itemId: string) =>
  answer(async () => {
    if (!z.uuid().safeParse(itemId).success)
      return json({ error: 'Item not found' }, 404);

    const view = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      const windowDays = await getReorderWindow(db, scope);
      return getReorderPoint(db, scope, itemId, { windowDays });
    });
    return json(view);
  });

// The Business's window in days.
export const getReorderWindowRoute = (userId: string) =>
  answer(async () => {
    const windowDays = await withDb(async db =>
      getReorderWindow(db, await invitationScopeFor(db, userId)),
    );
    return json({ windowDays });
  });

// Saves the Business's window (Admin only). A day count outside the list answers 400.
export const setReorderWindowRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = reorderWindowInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        { error: 'Check the window: choose 7, 14, 30, 60 or 90 days' },
        400,
      );

    const windowDays = await withDb(async db =>
      setReorderWindow(
        db,
        await invitationScopeFor(db, userId),
        parsed.data.windowDays,
      ),
    );
    return json({ windowDays });
  });
