import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET } from '@/constants';
import type { BusinessScope, TopProductRow, TopProductsPage } from '@/types';
import { addDays, isEndedOrder, rankTopProducts } from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { orderLine, salesOrder, shop } from './database/tables';
import { isBusinessPermitted } from './permissions';

// The top-selling products lists (T-51). Rows are grouped by shop and platform SKU (Gate 1).
// Only valid orders count (Q-ENG-4): cancelled and returned orders are left out, and
// in-progress orders count, as in the Sales overview net revenue. Each row takes the product
// name of its lowest-numbered line that has one (ties by name, A to Z).

export type TopProductsRange = { from: string; to: string };

export type TopProductsFilters = { platform?: string; shop?: string };

export class TopProductsForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'TopProductsForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const EMPTY_PAGE: TopProductsPage = { byRevenue: [], byQuantity: [] };

/** Top products by net revenue and by quantity, for a scope. Refuses a scope without the Sales grant. */
export const loadTopProducts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: TopProductsRange,
  filters: TopProductsFilters,
  limit: number,
): Promise<TopProductsPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new TopProductsForbiddenError();

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    const orders = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        shopName: shop.name,
        status: salesOrder.status,
      })
      .from(salesOrder)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          gte(salesOrder.orderTime, dayStart(range.from)),
          lt(salesOrder.orderTime, dayStart(addDays(range.to, 1))),
          filters.platform
            ? eq(shop.platformCode, filters.platform)
            : undefined,
          filters.shop ? eq(salesOrder.shopId, filters.shop) : undefined,
        ),
      );
    const validOrders = orders.filter(order => !isEndedOrder(order.status));
    if (validOrders.length === 0) return EMPTY_PAGE;

    const lines = await tx
      .select({
        salesOrderId: orderLine.salesOrderId,
        lineNo: orderLine.lineNo,
        sku: orderLine.sku,
        productName: orderLine.productName,
        quantity: orderLine.quantity,
        unitPrice: orderLine.unitPrice,
        discount: orderLine.discount,
      })
      .from(orderLine)
      .where(
        and(
          eq(orderLine.businessId, businessId),
          inArray(
            orderLine.salesOrderId,
            validOrders.map(order => order.id),
          ),
        ),
      );

    const orderById = new Map(validOrders.map(order => [order.id, order]));
    const rowByKey = new Map<string, TopProductRow>();
    const nameLineNoByKey = new Map<string, number>();
    for (const line of lines) {
      const order = orderById.get(line.salesOrderId);
      if (!order) continue;
      const key = `${order.shopId}:${line.sku}`;
      const row = rowByKey.get(key) ?? {
        key,
        shopId: order.shopId,
        shopName: order.shopName,
        sku: line.sku,
        productName: line.sku,
        revenue: 0,
        quantity: 0,
      };
      row.revenue += line.unitPrice * line.quantity - line.discount;
      row.quantity += line.quantity;
      const nameLineNo = nameLineNoByKey.get(key) ?? Number.POSITIVE_INFINITY;
      // Lowest line number wins; on a tie the name that sorts first, so the read is stable.
      const isNewName =
        line.productName !== null &&
        (line.lineNo < nameLineNo ||
          (line.lineNo === nameLineNo && line.productName < row.productName));
      if (line.productName && isNewName) {
        row.productName = line.productName;
        nameLineNoByKey.set(key, line.lineNo);
      }
      rowByKey.set(key, row);
    }

    const rows = [...rowByKey.values()];
    return {
      byRevenue: rankTopProducts(rows, 'revenue', limit),
      byQuantity: rankTopProducts(rows, 'quantity', limit),
    };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The top-products lists for the signed-in person's Business. */
export const loadTopProductsForUser = (
  userId: string,
  range: TopProductsRange,
  filters: TopProductsFilters,
  limit: number,
): Promise<TopProductsPage> =>
  withDb(async db =>
    loadTopProducts(
      db,
      await invitationScopeFor(db, userId),
      range,
      filters,
      limit,
    ),
  );
