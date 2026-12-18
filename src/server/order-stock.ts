import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import { LISTING_STATUS_LINKED } from '@/constants';
import { planOrderStock, type OrderStockInput } from '@/utils';
import type { BusinessContext } from './database';
import {
  listing,
  listingComponent,
  orderLine,
  salesOrder,
  stockLocation,
  stockMovement,
  stockReturn,
} from './database/tables';
import { addStockValue, valueOfReturnedUnits } from './stock-movements';
import {
  appToday,
  outflowPiecesIn,
  restockPiecesIn,
  saleValueOfPiece,
} from './lot-stock';
import { releaseSerialsOf, serialSkuIdsIn } from './serials';

// Stock from platform orders (T-73, spec m3-inventory Q-STK-3, Q-STK-5; design Q2, Q4).
// Runs inside the caller's transaction: the import writes its lines and this posts the
// stock in the same `withBusiness` call, so a failed import posts nothing.

export type OrderStockLine = {
  orderLineId: string;
  platformSkuId: string;
  quantity: number;
  returnedQuantity: number;
};

export type OrderStockOrder = {
  salesOrderId: string;
  orderTime: Date;
  previousStatus: string | null;
  status: string;
  lines: OrderStockLine[];
};

// The business date of an order in Vietnam time (UTC+7), the day its sale takes effect.
const orderDate = (time: Date) =>
  new Date(time.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const defaultLocationId = async ({ tx, businessId }: BusinessContext) => {
  const [location] = await tx
    .select({ id: stockLocation.id })
    .from(stockLocation)
    .where(
      and(
        eq(stockLocation.businessId, businessId),
        eq(stockLocation.isDefault, true),
      ),
    )
    .limit(1);
  if (!location) throw new Error('No default stock location for the Business');
  return location.id;
};

// The linked listings of a shop, keyed by platform SKU id, with their components.
const componentsByPlatformSku = async (
  { tx, businessId }: BusinessContext,
  shopId: string,
  platformSkuIds: string[],
) => {
  if (platformSkuIds.length === 0)
    return new Map<string, { skuId: string; quantity: number }[]>();
  const listings = await tx
    .select({ id: listing.id, platformSkuId: listing.platformSkuId })
    .from(listing)
    .where(
      and(
        eq(listing.businessId, businessId),
        eq(listing.shopId, shopId),
        eq(listing.status, LISTING_STATUS_LINKED),
        inArray(listing.platformSkuId, platformSkuIds),
      ),
    );
  if (listings.length === 0)
    return new Map<string, { skuId: string; quantity: number }[]>();

  const components = await tx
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
    );

  const byListing = new Map<string, { skuId: string; quantity: number }[]>();
  for (const component of components) {
    const list = byListing.get(component.listingId) ?? [];
    list.push({ skuId: component.skuId, quantity: component.quantity });
    byListing.set(component.listingId, list);
  }
  return new Map(
    listings.map(row => [row.platformSkuId, byListing.get(row.id) ?? []]),
  );
};

// Net units already deducted per order line and SKU: the sales minus the cancellations
// added back (a return to stock is not counted here; see the design, Q-STK-5).
const postedUnitsByLine = async (
  { tx, businessId }: BusinessContext,
  orderLineIds: string[],
) => {
  const posted = new Map<string, number>();
  if (orderLineIds.length === 0) return posted;
  const rows = await tx
    .select({
      orderLineId: stockMovement.orderLineId,
      skuId: stockMovement.skuId,
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, businessId),
        inArray(stockMovement.orderLineId, orderLineIds),
        inArray(stockMovement.movementType, ['sale', 'cancel_restock']),
      ),
    )
    .groupBy(stockMovement.orderLineId, stockMovement.skuId);
  for (const row of rows) {
    posted.set(`${row.orderLineId}|${row.skuId}`, -Number(row.total));
  }
  return posted;
};

// The waiting list: one awaiting row per order line and SKU. A row that exists in any
// state is not created again, so a re-import changes nothing (Q-STK-5).
const recordWaiting = async (
  { tx, businessId }: BusinessContext,
  orderLineId: string,
  skuId: string,
  units: number,
) => {
  const rows = await tx
    .select()
    .from(stockReturn)
    .where(
      and(
        eq(stockReturn.businessId, businessId),
        eq(stockReturn.orderLineId, orderLineId),
        eq(stockReturn.skuId, skuId),
      ),
    );
  if (rows.length === 0) {
    await tx.insert(stockReturn).values({
      businessId,
      orderLineId,
      skuId,
      quantity: units,
      state: 'awaiting',
    });
    return;
  }
  const awaiting = rows.find(row => row.state === 'awaiting');
  if (awaiting && awaiting.quantity !== units)
    await tx
      .update(stockReturn)
      .set({ quantity: units })
      .where(
        and(
          eq(stockReturn.businessId, businessId),
          eq(stockReturn.id, awaiting.id),
        ),
      );
};

// Posts the stock of the given order lines (each order's lines, with its previous status).
// Lines of a SKU with no linked listing are skipped: they deduct when the listing is
// confirmed (Q-STK-3).
export const applyOrderStock = async (
  context: BusinessContext,
  shopId: string,
  orders: OrderStockOrder[],
) => {
  const { tx, businessId, userId } = context;
  const allLines = orders.flatMap(order =>
    order.lines.map(line => ({ ...line, order })),
  );
  if (allLines.length === 0) return;

  const componentsOf = await componentsByPlatformSku(context, shopId, [
    ...new Set(allLines.map(line => line.platformSkuId)),
  ]);
  const linkedLines = allLines.filter(
    line => (componentsOf.get(line.platformSkuId) ?? []).length > 0,
  );
  if (linkedLines.length === 0) return;

  const locationId = await defaultLocationId(context);
  // A serial item leaves stock only with its serials (T-136): its sales post at assignment, so
  // the order does not deduct here.
  const serialSkus = await serialSkuIdsIn(context, [
    ...new Set([...componentsOf.values()].flat().map(c => c.skuId)),
  ]);
  const posted = await postedUnitsByLine(
    context,
    allLines.map(line => line.orderLineId),
  );

  for (const line of allLines) {
    const components = componentsOf.get(line.platformSkuId) ?? [];
    if (components.length === 0) continue;

    const input: OrderStockInput = {
      previousStatus: line.order.previousStatus,
      status: line.order.status,
      quantity: line.quantity,
      returnedQuantity: line.returnedQuantity,
      components: components.map(component => ({
        skuId: component.skuId,
        quantity: component.quantity,
        postedUnits: posted.get(`${line.orderLineId}|${component.skuId}`) ?? 0,
      })),
    };

    for (const movement of planOrderStock(input)) {
      const base = {
        businessId,
        skuId: movement.skuId,
        locationId,
        orderLineId: line.orderLineId,
        effectiveDate: orderDate(line.order.orderTime),
        createdBy: userId,
      };
      if (movement.sale !== 0 && !serialSkus.has(movement.skuId)) {
        // Sold units leave the lots soonest to expire first (T-68), at the average cost (T-79).
        const pieces = await outflowPiecesIn(
          context,
          movement.skuId,
          -movement.sale,
          appToday(),
        );
        for (const piece of pieces) {
          // Each unit costs its lot (T-27, Q-PRF-4); null when that lot has no cost yet.
          const value = await saleValueOfPiece(context, movement.skuId, piece);
          await tx.insert(stockMovement).values({
            ...base,
            movementType: 'sale',
            quantity: -piece.quantity,
            lotId: piece.lotId,
            value,
          });
          if (value !== null)
            await addStockValue(context, movement.skuId, value);
        }
      }
      if (movement.cancelRestock > 0 && serialSkus.has(movement.skuId)) {
        // Cancelled serial units are in stock again and unlinked from the line (Q-STK-5).
        const released = await releaseSerialsOf(
          context,
          line.orderLineId,
          movement.skuId,
          movement.cancelRestock,
        );
        if (released > 0) {
          const value = await valueOfReturnedUnits(
            context,
            line.orderLineId,
            movement.skuId,
            released,
          );
          await tx.insert(stockMovement).values({
            ...base,
            movementType: 'cancel_restock',
            quantity: released,
            value,
          });
          await addStockValue(context, movement.skuId, value);
        }
      }
      if (movement.cancelRestock > 0 && !serialSkus.has(movement.skuId)) {
        // Cancelled units go back to the lot they left from while it is in date (T-68), at
        // the cost they left at (P-VAL-1).
        const pieces = await restockPiecesIn(
          context,
          line.orderLineId,
          movement.skuId,
          movement.cancelRestock,
          appToday(),
        );
        for (const piece of pieces) {
          const value = await valueOfReturnedUnits(
            context,
            line.orderLineId,
            movement.skuId,
            piece.quantity,
          );
          await tx.insert(stockMovement).values({
            ...base,
            movementType: 'cancel_restock',
            quantity: piece.quantity,
            lotId: piece.lotId,
            value,
          });
          await addStockValue(context, movement.skuId, value);
        }
      }
      if (movement.waiting > 0)
        await recordWaiting(
          context,
          line.orderLineId,
          movement.skuId,
          movement.waiting,
        );
    }
  }
};

// Posts the sales of a listing that the Admin has just confirmed (Q-STK-3): every order
// line of that platform SKU in this shop. Lines already posted are not posted again.
export const applyPendingForListing = async (
  context: BusinessContext,
  shopId: string,
  platformSkuId: string,
) => {
  const { tx, businessId } = context;
  const rows = await tx
    .select({
      salesOrderId: salesOrder.id,
      orderTime: salesOrder.orderTime,
      status: salesOrder.status,
      lineId: orderLine.id,
      quantity: orderLine.quantity,
      raw: orderLine.raw,
    })
    .from(orderLine)
    .innerJoin(
      salesOrder,
      and(
        eq(salesOrder.businessId, orderLine.businessId),
        eq(salesOrder.id, orderLine.salesOrderId),
      ),
    )
    .where(
      and(
        eq(orderLine.businessId, businessId),
        eq(orderLine.sku, platformSkuId),
        eq(salesOrder.shopId, shopId),
      ),
    );

  const orders = new Map<string, OrderStockOrder>();
  for (const row of rows) {
    const order = orders.get(row.salesOrderId) ?? {
      salesOrderId: row.salesOrderId,
      orderTime: row.orderTime,
      previousStatus: row.status,
      status: row.status,
      lines: [],
    };
    order.lines.push({
      orderLineId: row.lineId,
      platformSkuId,
      quantity: row.quantity,
      returnedQuantity: returnedOf(row.raw as Record<string, string> | null),
    });
    orders.set(row.salesOrderId, order);
  }
  await applyOrderStock(context, shopId, [...orders.values()]);
};

// The `Sku Quantity of return` of an order line, 0 when the file leaves it empty.
export const returnedOf = (raw: Record<string, string> | null) => {
  const value = Number(raw?.['Sku Quantity of return'] ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
};
