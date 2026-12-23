import 'server-only';

import { and, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { APP_UTC_OFFSET, LISTING_STATUS_LINKED } from '@/constants';
import type {
  BusinessScope,
  SlowProductStats,
  SlowProductsPage,
} from '@/types';
import { addDays, isEndedOrder, rankSlowProducts, vietnamToday } from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  listing,
  listingComponent,
  orderLine,
  product,
  salesOrder,
  sku,
  stockMovement,
} from './database/tables';
import { isBusinessPermitted } from './permissions';
import { loadSlowThresholds } from './thresholds';

// The slow-selling base items (T-52, plan S3). Candidates are base items with stock on hand above
// zero. Each candidate's figures come from valid orders only: the current window is the 30 days
// ending today, the prior window the 30 days before it. A combo line counts its base items
// (quantity × component quantity), and its value is split by those units, as in T-51.

const WINDOW_DAYS = 30;

export class SlowProductsForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'SlowProductsForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

type Figures = {
  orders: Set<string>;
  revenueNow: number;
  revenuePrior: number;
  unitsNow: number;
};

const emptyFigures = (): Figures => ({
  orders: new Set(),
  revenueNow: 0,
  revenuePrior: 0,
  unitsNow: 0,
});

/** Slow-selling base items for a scope, as of `today` (a yyyy-mm-dd day in Vietnam time). */
export const loadSlowProducts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  today: string,
): Promise<SlowProductsPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new SlowProductsForbiddenError();

  const thresholds = await loadSlowThresholds(db, scope);
  const currentFrom = addDays(today, -(WINDOW_DAYS - 1));
  const priorFrom = addDays(today, -(WINDOW_DAYS * 2 - 1));
  const priorTo = addDays(today, -WINDOW_DAYS);

  return withBusiness(db, scope, async ({ tx, businessId }) => {
    const stockRows = await tx
      .select({
        skuId: stockMovement.skuId,
        stock: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
      })
      .from(stockMovement)
      .where(
        and(
          eq(stockMovement.businessId, businessId),
          lte(stockMovement.effectiveDate, today),
        ),
      )
      .groupBy(stockMovement.skuId);
    const stockBySku = new Map(stockRows.map(row => [row.skuId, row.stock]));
    const candidateIds = [...stockBySku.entries()]
      .filter(([, stock]) => stock > 0)
      .map(([skuId]) => skuId);
    if (candidateIds.length === 0) return { rows: [] };

    const items = await tx
      .select({ id: sku.id, code: sku.code, productName: product.name })
      .from(sku)
      .innerJoin(
        product,
        and(
          eq(product.businessId, sku.businessId),
          eq(product.id, sku.productId),
        ),
      )
      .where(
        and(eq(sku.businessId, businessId), inArray(sku.id, candidateIds)),
      );

    const orders = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        status: salesOrder.status,
        orderTime: salesOrder.orderTime,
      })
      .from(salesOrder)
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          gte(salesOrder.orderTime, dayStart(priorFrom)),
          lt(salesOrder.orderTime, dayStart(addDays(today, 1))),
        ),
      );
    const windowOf = new Map<string, 'current' | 'prior'>();
    for (const order of orders) {
      if (isEndedOrder(order.status)) continue;
      const day = vietnamToday(order.orderTime);
      if (day >= currentFrom && day <= today) windowOf.set(order.id, 'current');
      else if (day >= priorFrom && day <= priorTo)
        windowOf.set(order.id, 'prior');
    }
    const windowOrders = orders.filter(order => windowOf.has(order.id));

    const lines = windowOrders.length
      ? await tx
          .select({
            salesOrderId: orderLine.salesOrderId,
            sku: orderLine.sku,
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
                windowOrders.map(order => order.id),
              ),
            ),
          )
      : [];

    const shopIds = [...new Set(windowOrders.map(order => order.shopId))];
    const listings = shopIds.length
      ? await tx
          .select({
            id: listing.id,
            shopId: listing.shopId,
            platformSkuId: listing.platformSkuId,
            status: listing.status,
          })
          .from(listing)
          .where(
            and(
              eq(listing.businessId, businessId),
              inArray(listing.shopId, shopIds),
            ),
          )
      : [];
    const components = listings.length
      ? await tx
          .select({
            listingId: listingComponent.listingId,
            skuId: listingComponent.skuId,
            quantity: listingComponent.quantity,
          })
          .from(listingComponent)
          .where(
            and(
              eq(listingComponent.businessId, businessId),
              inArray(
                listingComponent.listingId,
                listings.map(row => row.id),
              ),
            ),
          )
      : [];

    const linkByShopSku = new Map<string, string>();
    for (const row of listings) {
      if (row.status === LISTING_STATUS_LINKED) {
        linkByShopSku.set(`${row.shopId}:${row.platformSkuId}`, row.id);
      }
    }
    const componentsByListing = new Map<string, typeof components>();
    for (const component of components) {
      componentsByListing.set(component.listingId, [
        ...(componentsByListing.get(component.listingId) ?? []),
        component,
      ]);
    }
    const orderById = new Map(windowOrders.map(order => [order.id, order]));
    const figures = new Map<string, Figures>(
      items.map(item => [item.id, emptyFigures()]),
    );

    for (const line of lines) {
      const order = orderById.get(line.salesOrderId);
      if (!order) continue;
      const timing = windowOf.get(order.id);
      const value = line.unitPrice * line.quantity - line.discount;
      const listingId = linkByShopSku.get(`${order.shopId}:${line.sku}`);
      const linked = listingId
        ? (componentsByListing.get(listingId) ?? [])
        : [];
      if (linked.length === 0) continue;

      // Units per component; the line value follows the units, the last component takes the rest.
      const unitsOf = linked.map(
        component => line.quantity * component.quantity,
      );
      const totalUnits = unitsOf.reduce((total, units) => total + units, 0);
      let remaining = value;
      linked.forEach((component, index) => {
        const isLast = index === linked.length - 1;
        const share = isLast
          ? remaining
          : Math.floor((value * unitsOf[index]) / totalUnits);
        remaining -= share;
        const item = figures.get(component.skuId);
        if (!item) return;
        if (timing === 'current') {
          item.orders.add(order.id);
          item.revenueNow += share;
          item.unitsNow += unitsOf[index];
        } else {
          item.revenuePrior += share;
        }
      });
    }

    const stats: SlowProductStats[] = items.map(item => {
      const figure = figures.get(item.id) ?? emptyFigures();
      return {
        itemId: item.id,
        itemName: `${item.productName} ${item.code}`,
        ordersNow: figure.orders.size,
        revenueNow: figure.revenueNow,
        revenuePrior: figure.revenuePrior,
        unitsNow: figure.unitsNow,
        stock: stockBySku.get(item.id) ?? 0,
      };
    });
    return { rows: rankSlowProducts(stats, thresholds) };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The slow-selling base items for the signed-in person's Business, as of `today`. */
export const loadSlowProductsForUser = (
  userId: string,
  today: string,
): Promise<SlowProductsPage> =>
  withDb(async db =>
    loadSlowProducts(db, await invitationScopeFor(db, userId), today),
  );
