import 'server-only';

import { and, eq, ne, sql } from 'drizzle-orm';
import {
  SHOP_SOURCE_CODE,
  type ShopPlatformCode,
  type ShopStatus,
} from '@/constants';
import type { CreateShopInput } from '@/schemas';
import type { BusinessScope, Shop, ShopView } from '@/types';
import { normalizeShopName } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { listShops } from './database/queries';
import { recordChange } from './change-log';
import { shop } from './database/tables';
import { assertAdmin } from './module-access';

// Manage shops (T-30, spec m2-shops-connections, Q-SHOP-1 to Q-SHOP-3). Every
// function runs inside `withBusiness`, so it only sees the caller's Business, and
// only an Admin changes a shop. Shops are never deleted: a shop is deactivated.
// The shop record holds shop data only; a platform connection is its own record.

// A refused shop request, with the HTTP status the API answers.
export class ShopError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Context = BusinessContext;

const toView = (row: Shop): ShopView => ({
  id: row.id,
  name: row.name,
  platform: row.platformCode as ShopPlatformCode,
  status: row.status as ShopStatus,
  createdAt: row.createdAt.toISOString(),
});

// A shop of the caller's Business by id. Another Business's shop is not found,
// so its id reveals nothing (RLS and this filter both apply).
const findShop = async ({ tx, businessId }: Context, shopId: string) => {
  const [row] = await tx
    .select()
    .from(shop)
    .where(and(eq(shop.businessId, businessId), eq(shop.id, shopId)))
    .limit(1);
  if (!row) throw new ShopError(404, 'Shop not found');
  return row;
};

// Whether another shop of the Business already uses this name, with the same
// case-and-spaces rule as the unique index (Q-SHOP-3).
const isNameTaken = async (
  { tx, businessId }: Context,
  name: string,
  exceptShopId?: string,
) => {
  const [row] = await tx
    .select({ id: shop.id })
    .from(shop)
    .where(
      and(
        eq(shop.businessId, businessId),
        sql`lower(btrim(${shop.name})) = ${normalizeShopName(name)}`,
        exceptShopId ? ne(shop.id, exceptShopId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
};

const NAME_TAKEN = 'A shop with this name already exists in this Business';

// The unique index is the last guard against two requests with one name.
const isUniqueViolation = (error: unknown): boolean => {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : undefined;
  const causeCode =
    typeof error === 'object' && error !== null && 'cause' in error
      ? (error.cause as { code?: unknown } | undefined)?.code
      : undefined;
  return code === '23505' || causeCode === '23505';
};

const createShopIn = async (
  context: Context,
  input: CreateShopInput,
): Promise<ShopView> => {
  await assertAdmin(context);
  if (await isNameTaken(context, input.name))
    throw new ShopError(409, NAME_TAKEN);

  const [row] = await context.tx
    .insert(shop)
    .values({
      businessId: context.businessId,
      name: input.name,
      platformCode: input.platform,
      status: 'active',
      sourceCode: SHOP_SOURCE_CODE,
    })
    .returning();

  await recordChange(context, {
    action: 'shop.created',
    recordType: 'shop',
    recordId: row.id,
    after: { name: row.name, platform: row.platformCode, status: row.status },
  });
  return toView(row);
};

// Adds an active shop on one platform (Admin only).
export const createShop = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: CreateShopInput,
): Promise<ShopView> =>
  withBusiness(db, scope, context => createShopIn(context, input));

// Renames a shop (Admin only). The platform is not an input, so it cannot change.
export const renameShop = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
  name: string,
): Promise<ShopView> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const before = await findShop(context, shopId);
    if (await isNameTaken(context, name, shopId))
      throw new ShopError(409, NAME_TAKEN);

    const [row] = await context.tx
      .update(shop)
      .set({ name })
      .where(and(eq(shop.businessId, context.businessId), eq(shop.id, shopId)))
      .returning()
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) throw new ShopError(409, NAME_TAKEN);
        throw error;
      });

    if (before.name !== name)
      await recordChange(context, {
        action: 'shop.renamed',
        recordType: 'shop',
        recordId: shopId,
        before: { name: before.name },
        after: { name: row.name },
      });
    return toView(row);
  });

// Deactivates or reactivates a shop (Admin only). The shop keeps its row and its
// data; an inactive shop leaves the filters, imports and numbers (Q-SHOP-2).
export const setShopStatus = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
  status: ShopStatus,
): Promise<ShopView> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const before = await findShop(context, shopId);
    if (before.status === status) return toView(before);

    const [row] = await context.tx
      .update(shop)
      .set({ status })
      .where(and(eq(shop.businessId, context.businessId), eq(shop.id, shopId)))
      .returning();

    await recordChange(context, {
      action: status === 'inactive' ? 'shop.deactivated' : 'shop.reactivated',
      recordType: 'shop',
      recordId: shopId,
      before: { status: before.status },
      after: { status },
    });
    return toView(row);
  });

// Every shop of the Business, active and inactive (Admin only, for the Shops page).
export const loadShops = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ShopView[]> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    return (await listShops(context)).map(toView);
  });
