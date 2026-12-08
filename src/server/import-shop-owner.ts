import 'server-only';

import { and, eq, inArray, ne } from 'drizzle-orm';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  affiliateLine,
  importBatch,
  salesOrder,
  settlementLine,
  shop,
} from './database/tables';

// Q-IMP-8 step 2 (T-37, spec m2-import-entry): an order id already stored under another
// shop of the same Business means the file belongs to that shop. Returns that shop's
// name, or null when no order of the file is stored under another shop.

const SOURCES = [settlementLine, affiliateLine, salesOrder] as const;

const otherShopIdOf = async (
  { tx, businessId }: BusinessContext,
  shopId: string,
  orderIds: string[],
): Promise<string | null> => {
  for (const table of SOURCES) {
    const [found] = await tx
      .select({ shopId: table.shopId })
      .from(table)
      .where(
        and(
          eq(table.businessId, businessId),
          ne(table.shopId, shopId),
          inArray(table.platformOrderId, orderIds),
        ),
      )
      .limit(1);
    if (found) return found.shopId;
  }
  return null;
};

export const otherShopNameOf = async (
  context: BusinessContext,
  shopId: string,
  orderIds: string[],
): Promise<string | null> => {
  if (orderIds.length === 0) return null;
  const otherId = await otherShopIdOf(context, shopId, orderIds);
  if (otherId === null) return null;
  const [row] = await context.tx
    .select({ name: shop.name })
    .from(shop)
    .where(and(eq(shop.businessId, context.businessId), eq(shop.id, otherId)));
  return row?.name ?? null;
};

// Q-IMP-9: a shop's first import is confirmed by the Admin. A shop with no completed
// import yet is in its first import.
const isFirstImport = async (
  { tx, businessId }: BusinessContext,
  shopId: string,
): Promise<boolean> => {
  const [found] = await tx
    .select({ id: importBatch.id })
    .from(importBatch)
    .where(
      and(
        eq(importBatch.businessId, businessId),
        eq(importBatch.shopId, shopId),
      ),
    )
    .limit(1);
  return found === undefined;
};

export const firstImportOfShop = (
  db: TenantDatabase,
  scope: BusinessScope,
  shopId: string,
): Promise<boolean> =>
  withBusiness(db, scope, context => isFirstImport(context, shopId));

// The first-import check of an import, run inside its transaction after the Admin and
// shop checks; the import writes nothing when it refuses.
export const requireShopConfirmed = async (
  context: BusinessContext,
  shopId: string,
  confirmed: boolean,
): Promise<string | null> =>
  shopConfirmationProblem(await isFirstImport(context, shopId), confirmed);

// The refusal of a first import the Admin has not confirmed; null when it may go on.
export const shopConfirmationProblem = (
  firstImport: boolean,
  confirmed: boolean,
): string | null =>
  firstImport && !confirmed
    ? 'This is the first import of this shop. Confirm that the file belongs to it.'
    : null;
