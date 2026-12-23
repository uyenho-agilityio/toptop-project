import 'server-only';

import { and, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import {
  APP_UTC_OFFSET,
  LISTING_STATUS_LINKED,
  type OrderOutcome,
} from '@/constants';
import type {
  BusinessScope,
  ProblemProductStats,
  ProblemProductsPage,
} from '@/types';
import {
  addDays,
  isEndedOrder,
  rankProblemProducts,
  vietnamToday,
} from '@/utils';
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
import { loadProblemThresholds } from './thresholds';

// The products with problems (T-53, design-t53.md). Candidates are base items with stock on hand
// above zero, or with an order in the current window. The current window is the 30 days ending
// today, the prior one the 30 days before it. Revenue and units come from valid orders only, as in
// T-52; the order counts and the outcomes include the cancelled and returned orders. A combo line
// counts its base items (quantity × component quantity), and its value is split by those units.

const WINDOW_DAYS = 30;

export class ProblemProductsForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'ProblemProductsForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

type Figures = {
  placed: Set<string>;
  ended: Set<string>;
  revenueNow: number;
  revenuePrior: number;
  unitsNow: number;
};

const emptyFigures = (): Figures => ({
  placed: new Set(),
  ended: new Set(),
  revenueNow: 0,
  revenuePrior: 0,
  unitsNow: 0,
});

/** The products with problems for a scope, as of `today` (a yyyy-mm-dd day in Vietnam time). */
export const loadProblemProducts = async (
  db: TenantDatabase,
  scope: BusinessScope,
  today: string,
): Promise<ProblemProductsPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new ProblemProductsForbiddenError();

  const thresholds = await loadProblemThresholds(db, scope);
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

    const orders = await tx
      .select({
        id: salesOrder.id,
        platformOrderId: salesOrder.platformOrderId,
        shopId: salesOrder.shopId,
        status: salesOrder.status,
        outcome: salesOrder.outcome,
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
    const figures = new Map<string, Figures>();

    for (const line of lines) {
      const order = orderById.get(line.salesOrderId);
      if (!order) continue;
      const timing = windowOf.get(order.id);
      const ended = isEndedOrder(order.status);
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
        const item = figures.get(component.skuId) ?? emptyFigures();
        figures.set(component.skuId, item);
        if (timing === 'current') item.placed.add(order.id);
        if (timing === 'current' && ended) item.ended.add(order.id);
        if (ended) return;
        if (timing === 'current') {
          item.revenueNow += share;
          item.unitsNow += unitsOf[index];
        } else {
          item.revenuePrior += share;
        }
      });
    }

    const candidateIds = [
      ...new Set([
        ...[...stockBySku.entries()]
          .filter(([, stock]) => stock > 0)
          .map(([skuId]) => skuId),
        ...[...figures.entries()]
          .filter(([, figure]) => figure.placed.size > 0)
          .map(([skuId]) => skuId),
      ]),
    ];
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

    const stats: ProblemProductStats[] = items.map(item => {
      const figure = figures.get(item.id) ?? emptyFigures();
      const outcomeCounts: Partial<Record<OrderOutcome, number>> = {};
      for (const orderId of figure.ended) {
        const outcome = orderById.get(orderId)?.outcome as OrderOutcome;
        outcomeCounts[outcome] = (outcomeCounts[outcome] ?? 0) + 1;
      }
      return {
        itemId: item.id,
        itemName: `${item.productName} ${item.code}`,
        placedNow: figure.placed.size,
        endedNow: figure.ended.size,
        outcomeCounts,
        revenueNow: figure.revenueNow,
        revenuePrior: figure.revenuePrior,
        unitsNow: figure.unitsNow,
        stock: stockBySku.get(item.id) ?? 0,
      };
    });
    return { rows: rankProblemProducts(stats, thresholds) };
  });
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The products with problems for the signed-in person's Business, as of `today`. */
export const loadProblemProductsForUser = (
  userId: string,
  today: string,
): Promise<ProblemProductsPage> =>
  withDb(async db =>
    loadProblemProducts(db, await invitationScopeFor(db, userId), today),
  );
