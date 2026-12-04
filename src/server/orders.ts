import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, type ShopPlatformCode } from '@/constants';
import type {
  BusinessScope,
  DateRange,
  FilterShop,
  MetricsComparison,
  OrderLineRecord,
  OrderRecord,
  OrderStatus,
} from '@/types';
import { addDays, compareMetrics, computeMetrics, vietnamToday } from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import { listActiveShops } from './database/queries';
import { orderLine, salesOrder } from './database/tables';

// The reads behind the Overview's numbers (spec m2-shops-connections, Q-FLT-3,
// m2-import-entry). Each read runs inside `withBusiness`, so RLS and the Business
// filter both apply; the engine (`computeMetrics`) does the arithmetic.

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

/** The active shops of the Business, for the platform and shop filter (Q-SHOP-2). */
export const loadFilterShops = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<FilterShop[]> =>
  withBusiness(db, scope, async context =>
    (await listActiveShops(context)).map(row => ({
      id: row.id,
      name: row.name,
      platform: row.platformCode as ShopPlatformCode,
    })),
  );

/**
 * The orders of the chosen shops whose Vietnam day is in the range, with their
 * lines (Q-ENG-2). No shop chosen reads nothing.
 */
export const loadOrderRecords = (
  db: TenantDatabase,
  scope: BusinessScope,
  { from, to, shopIds }: DateRange & { shopIds: readonly string[] },
): Promise<OrderRecord[]> => {
  return withBusiness(db, scope, async ({ tx, businessId }) => {
    // No shop chosen reads nothing, but still runs inside withBusiness (membership and scope).
    if (shopIds.length === 0) return [];
    const rows = await tx
      .select({
        id: salesOrder.id,
        shopId: salesOrder.shopId,
        orderTime: salesOrder.orderTime,
        status: salesOrder.status,
        quantity: orderLine.quantity,
        price: orderLine.unitPrice,
        discount: orderLine.discount,
      })
      .from(salesOrder)
      .leftJoin(
        orderLine,
        and(
          eq(orderLine.businessId, salesOrder.businessId),
          eq(orderLine.salesOrderId, salesOrder.id),
        ),
      )
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          inArray(salesOrder.shopId, [...shopIds]),
          gte(salesOrder.orderTime, dayStart(from)),
          lt(salesOrder.orderTime, dayStart(addDays(to, 1))),
        ),
      );

    const byId = new Map<
      string,
      { order: Omit<OrderRecord, 'lines'>; lines: OrderLineRecord[] }
    >();
    for (const row of rows) {
      let entry = byId.get(row.id);
      if (!entry) {
        entry = {
          order: {
            id: row.id,
            businessId,
            shopId: row.shopId,
            date: vietnamToday(row.orderTime),
            status: row.status as OrderStatus,
          },
          lines: [],
        };
        byId.set(row.id, entry);
      }
      if (
        row.quantity !== null &&
        row.price !== null &&
        row.discount !== null
      ) {
        entry.lines.push({
          quantity: row.quantity,
          price: row.price,
          discount: row.discount,
        });
      }
    }
    return [...byId.values()].map(({ order, lines }) => ({ ...order, lines }));
  });
};

/**
 * The Overview's Orders and Revenue, now and for the range before it, through the
 * engine (Q-FLT-3). Cost and profit stay not entered (Q-ENG-1).
 */
export const loadOverviewComparison = async (
  db: TenantDatabase,
  scope: BusinessScope,
  input: {
    current: DateRange;
    previous: DateRange;
    shopIds: readonly string[];
  },
): Promise<MetricsComparison> => {
  const { current, previous, shopIds } = input;
  // One read covers both ranges: the previous range ends before the current one starts.
  const orders = await loadOrderRecords(db, scope, {
    from: previous.from,
    to: current.to,
    shopIds,
  });
  const base = { scope, orders, shopIds };
  return compareMetrics(
    computeMetrics({ ...base, range: current }),
    computeMetrics({ ...base, range: previous }),
  );
};
