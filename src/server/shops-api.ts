import 'server-only';

import {
  createShopInputSchema,
  shopIdSchema,
  updateShopInputSchema,
} from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  createShop,
  loadShops,
  renameShop,
  setShopStatus,
  ShopError,
} from './shops';

// The shop API (T-30). Each function runs for an account that has already passed
// `withAccess('admin')`; it resolves the caller's Business, runs the Business-scoped
// service and turns its errors into HTTP responses. There is no DELETE: shops are
// deactivated, never deleted (Q-SHOP-2).

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ShopError || error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The shops of the caller's Business, active and inactive (Admin only). The
// Shops page calls this loader.
export const loadShopsForUser = (userId: string) =>
  withDb(async db => loadShops(db, await invitationScopeFor(db, userId)));

export const listShopsRoute = (userId: string) =>
  answer(async () => json({ shops: await loadShopsForUser(userId) }));

// Adds an active shop (Admin only).
export const createShopRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = createShopInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        { error: 'Enter a name of 1 to 80 characters and a platform' },
        400,
      );

    const shop = await withDb(async db =>
      createShop(db, await invitationScopeFor(db, userId), parsed.data),
    );
    return json(shop, 201);
  });

// Renames and/or deactivates or reactivates one shop (Admin only). The body is
// validated first, so a platform in it is refused with 400.
export const updateShopRoute = (
  userId: string,
  shopId: string,
  request: Request,
) =>
  answer(async () => {
    if (!shopIdSchema.safeParse(shopId).success)
      return json({ error: 'Shop not found' }, 404);
    const parsed = updateShopInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Send a new name or a status, nothing else' }, 400);

    const shop = await withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      const { name, status } = parsed.data;
      const renamed =
        name === undefined
          ? undefined
          : await renameShop(db, scope, shopId, name);
      const changed =
        status === undefined
          ? undefined
          : await setShopStatus(db, scope, shopId, status);
      return changed ?? renamed;
    });
    return json(shop);
  });
