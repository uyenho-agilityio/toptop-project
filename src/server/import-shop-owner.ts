import 'server-only';

import { and, eq, inArray, ne } from 'drizzle-orm';
import type { BusinessContext } from './database';
import {
  affiliateLine,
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
