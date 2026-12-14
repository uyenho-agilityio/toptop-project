import 'server-only';

import { and, eq, ne, sql } from 'drizzle-orm';
import { APP_TIME_ZONE, REORDER_WINDOW_DEFAULT } from '@/constants';
import type { BusinessScope, ReorderPointView } from '@/types';
import { computeReorderPoint } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  listing,
  listingComponent,
  orderLine,
  reorderSetting,
  salesOrder,
  sku,
  supplier,
  skuSupplier,
} from './database/tables';
import { InventoryItemError } from './inventory-items';
import { assertAdmin, canOpenModule } from './module-access';

// The reorder point of one item (T-69, spec m3-inventory Q-ROP-1 to Q-ROP-4). Units sold
// are counted from order lines of linked platform products, multiplied by the item's
// share of each product (listing_component). Cancelled orders are not counted; returned
// orders are (design round 1 Q4). The lead time is the item's own, else the main
// supplier's (Q-ROP-1).

const NO_ACCESS = 'No access to the inventory';
const NOT_FOUND = 'Item not found';
const DAY_MS = 24 * 60 * 60 * 1000;

// The calendar day (YYYY-MM-DD) of a moment, in the app's time zone (Asia/Ho_Chi_Minh).
export const dayInZone = (moment: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(moment);

// Units sold per item over the window ending today (T-71 reuses it for the whole list).
// Cancelled orders are not counted; returned orders are. Keyed by item id.
export const unitsSoldBySku = async (
  context: BusinessContext,
  windowDays: number,
  now: Date,
): Promise<Map<string, number>> => {
  // The window is the calendar days ending today, today included.
  const firstDay = dayInZone(
    new Date(now.getTime() - (windowDays - 1) * DAY_MS),
  );
  const today = dayInZone(now);
  const orderDay = sql`to_char(${salesOrder.orderTime} at time zone ${APP_TIME_ZONE}, 'YYYY-MM-DD')`;

  const rows = await context.tx
    .select({
      skuId: listingComponent.skuId,
      units: sql<number>`coalesce(sum(${orderLine.quantity} * ${listingComponent.quantity}), 0)::int`,
    })
    .from(orderLine)
    .innerJoin(
      salesOrder,
      and(
        eq(salesOrder.businessId, orderLine.businessId),
        eq(salesOrder.id, orderLine.salesOrderId),
      ),
    )
    .innerJoin(
      listing,
      and(
        eq(listing.businessId, salesOrder.businessId),
        eq(listing.shopId, salesOrder.shopId),
        eq(listing.platformSkuId, orderLine.sku),
        eq(listing.status, 'linked'),
      ),
    )
    .innerJoin(
      listingComponent,
      and(
        eq(listingComponent.businessId, listing.businessId),
        eq(listingComponent.listingId, listing.id),
      ),
    )
    .where(
      and(
        eq(orderLine.businessId, context.businessId),
        ne(salesOrder.status, 'cancelled'),
        sql`${orderDay} >= ${firstDay}`,
        sql`${orderDay} <= ${today}`,
      ),
    )
    .groupBy(listingComponent.skuId);

  return new Map(rows.map(row => [row.skuId, Number(row.units)]));
};

export const getReorderPoint = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
  options: { windowDays: number; now?: Date },
): Promise<ReorderPointView> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    const [item] = await context.tx
      .select({
        id: sku.id,
        leadTimeDays: sku.leadTimeDays,
        supplierLeadTimeDays: supplier.leadTimeDays,
        safetyStock: sku.safetyStock,
        manualReorderLevel: sku.manualReorderLevel,
      })
      .from(sku)
      .leftJoin(
        skuSupplier,
        and(
          eq(skuSupplier.businessId, sku.businessId),
          eq(skuSupplier.skuId, sku.id),
          eq(skuSupplier.isMain, true),
        ),
      )
      .leftJoin(
        supplier,
        and(
          eq(supplier.businessId, skuSupplier.businessId),
          eq(supplier.id, skuSupplier.supplierId),
        ),
      )
      .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));
    if (!item) throw new InventoryItemError(404, NOT_FOUND);

    const now = options.now ?? new Date();
    const unitsSold =
      (await unitsSoldBySku(context, options.windowDays, now)).get(item.id) ??
      0;
    const leadTimeDays = item.leadTimeDays ?? item.supplierLeadTimeDays;
    const result = computeReorderPoint({
      unitsSold,
      days: options.windowDays,
      leadTimeDays,
      safetyStock: item.safetyStock,
    });
    const manual = item.manualReorderLevel !== null;

    return {
      skuId: item.id,
      windowDays: options.windowDays,
      unitsSold,
      averagePerDay: unitsSold / options.windowDays,
      leadTimeDays,
      safetyStock: item.safetyStock,
      calculated: result.value,
      manual,
      value: manual ? item.manualReorderLevel : result.value,
      // A manual level needs no inputs, so nothing is reported missing (T-70, Q-ROP-4).
      missing: manual ? [] : result.missing,
    };
  });

// The window the Business uses (T-69, Q-ROP-1). Reading it is open to the Business; it is
// the default 30 days until the Admin sets one.
export const getReorderWindow = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<number> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select({ windowDays: reorderSetting.windowDays })
      .from(reorderSetting)
      .where(eq(reorderSetting.businessId, context.businessId));
    return row?.windowDays ?? REORDER_WINDOW_DEFAULT;
  });

// Saves the window for the whole Business (Admin only, checked here).
export const setReorderWindow = (
  db: TenantDatabase,
  scope: BusinessScope,
  windowDays: number,
): Promise<number> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    await context.tx
      .insert(reorderSetting)
      .values({ businessId: context.businessId, windowDays })
      .onConflictDoUpdate({
        target: reorderSetting.businessId,
        set: { windowDays },
      });
    return windowDays;
  });
