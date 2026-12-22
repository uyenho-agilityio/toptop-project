import 'server-only';

import { and, eq, gte, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import {
  APP_TIME_ZONE,
  LISTING_STATUS_LINKED,
  SERIAL_TRACKING_FROM,
} from '@/constants';
import { checkSerialEntry } from '@/utils';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  listing,
  listingComponent,
  orderLine,
  product,
  stockSerialHistory,
  salesOrder,
  sku,
  stockMovement,
  stockSerial,
} from './database/tables';
import {
  addStockValue,
  defaultLocationId,
  valueOutflow,
} from './stock-movements';

// Serial units of a serial-tracked item (T-136, spec m3-inventory Q-TRK-5). A serial item leaves
// stock only with its serials: an order for it deducts a unit when that unit's serial is
// assigned at packing. Receipt writes one unit row per serial; a return takes the exact serials.

type Context = BusinessContext;

// A refused serial step; the status code and the reason code (a key the screen translates).
export class SerialError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'SerialError';
  }
}

// Today's calendar day in the app's time zone (YYYY-MM-DD).
const todayIn = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(
    new Date(),
  );

// The serials of the list that the Business already holds, in any item.
export const serialsHeldIn = async (context: Context, serials: string[]) => {
  if (serials.length === 0) return [];
  const rows = await context.tx
    .select({ serial: stockSerial.serial })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(stockSerial.serial, serials),
      ),
    );
  return rows.map(row => row.serial);
};

// Writes one unit per serial, in stock, linked to the receipt line that brought it in.
export const recordReceivedSerials = async (
  context: Context,
  input: {
    skuId: string;
    receivedMovementId: string;
    receivedOn: string;
    serials: string[];
  },
) => {
  if (input.serials.length === 0) return;
  await context.tx.insert(stockSerial).values(
    input.serials.map(serial => ({
      businessId: context.businessId,
      skuId: input.skuId,
      serial,
      status: 'in_stock',
      receivedMovementId: input.receivedMovementId,
      receivedOn: input.receivedOn,
    })),
  );
};

// The tracking mode of the product that owns an item (Q-TRK-1).
export const trackingModeOfSku = async (context: Context, skuId: string) => {
  const [row] = await context.tx
    .select({ trackingMode: product.trackingMode })
    .from(sku)
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .limit(1);
  return row?.trackingMode ?? 'quantity';
};

// The items of the given list that are serial-tracked.
export const serialSkuIdsIn = async (context: Context, skuIds: string[]) => {
  if (skuIds.length === 0) return new Set<string>();
  const rows = await context.tx
    .select({ id: sku.id })
    .from(sku)
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(
      and(
        eq(sku.businessId, context.businessId),
        inArray(sku.id, skuIds),
        eq(product.trackingMode, 'serial'),
      ),
    );
  return new Set(rows.map(row => row.id));
};

// An order that needs serials: not cancelled (a returned order was shipped, so it had its serials
// at packing and still needs them), and created from the tracking start (SERIAL_TRACKING_FROM).
const needsSerialsFilter = and(
  ne(salesOrder.status, 'cancelled'),
  gte(salesOrder.createdAt, SERIAL_TRACKING_FROM),
);

// The units an order line needs of one item: the listing's component quantity times the line
// quantity. Zero for a cancelled order, an order from before the tracking start, or a line with
// no linked listing (it deducts when the listing is confirmed, Q-STK-3).
export const requiredUnitsOf = async (
  context: Context,
  orderLineId: string,
  skuId: string,
) => {
  const [row] = await context.tx
    .select({
      status: salesOrder.status,
      lineQuantity: orderLine.quantity,
      componentQuantity: listingComponent.quantity,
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
        eq(listing.businessId, orderLine.businessId),
        eq(listing.shopId, salesOrder.shopId),
        eq(listing.platformSkuId, orderLine.sku),
        eq(listing.status, LISTING_STATUS_LINKED),
      ),
    )
    .innerJoin(
      listingComponent,
      and(
        eq(listingComponent.businessId, listing.businessId),
        eq(listingComponent.listingId, listing.id),
        eq(listingComponent.skuId, skuId),
      ),
    )
    .where(
      and(
        eq(orderLine.businessId, context.businessId),
        eq(orderLine.id, orderLineId),
        needsSerialsFilter,
      ),
    )
    .limit(1);
  if (!row) return 0;
  return row.componentQuantity * row.lineQuantity;
};

// The units of an order line still without a serial: what it needs less the serial units
// already linked to that line.
export const unassignedUnitsOf = async (
  context: Context,
  orderLineId: string,
  skuId: string,
) => {
  const required = await requiredUnitsOf(context, orderLineId, skuId);
  const [linked] = await context.tx
    .select({ units: sql<number>`count(*)::int` })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        eq(stockSerial.orderLineId, orderLineId),
        eq(stockSerial.skuId, skuId),
      ),
    );
  return Math.max(0, required - linked.units);
};

// Links serials to an order line at packing (Q-TRK-5). Each serial must be in stock for this
// item, and no more serials than the line has unassigned units. Each unit deducts one unit of
// stock on the day of assignment, at the average cost.
// The row ids of the given serials of one SKU in the Business. Updates then match rows by id
// (and Business), not by serial text.
const unitIdsOf = async (
  context: Context,
  skuId: string,
  serials: readonly string[],
) =>
  (
    await context.tx
      .select({ id: stockSerial.id })
      .from(stockSerial)
      .where(
        and(
          eq(stockSerial.businessId, context.businessId),
          eq(stockSerial.skuId, skuId),
          inArray(stockSerial.serial, [...serials]),
        ),
      )
  ).map(row => row.id);

// Locks the order line row, so two requests for one line count and link its units one at a time.
// Without it, both could pass the unassigned-units check and link more serials than the line has.
const lockOrderLine = async (context: Context, orderLineId: string) => {
  await context.tx
    .select({ id: orderLine.id })
    .from(orderLine)
    .where(
      and(
        eq(orderLine.businessId, context.businessId),
        eq(orderLine.id, orderLineId),
      ),
    )
    .for('update');
};

export const assignSerials = async (
  context: Context,
  input: { orderLineId: string; skuId: string; serials: string[] },
) => {
  if (input.serials.length === 0) return;
  await lockOrderLine(context, input.orderLineId);
  const unassigned = await unassignedUnitsOf(
    context,
    input.orderLineId,
    input.skuId,
  );
  if (input.serials.length > unassigned)
    throw new SerialError(409, 'serials_exceed_unassigned');

  const units = await context.tx
    .select({
      serial: stockSerial.serial,
      skuId: stockSerial.skuId,
      status: stockSerial.status,
    })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(stockSerial.serial, input.serials),
      ),
    )
    .for('update');
  const inStock = (serial: string) =>
    units.some(
      unit =>
        unit.serial === serial &&
        unit.skuId === input.skuId &&
        (unit.status === 'in_stock' || unit.status === 'returned_sellable'),
    );
  if (!input.serials.every(inStock))
    throw new SerialError(409, 'serial_not_in_stock');

  // A returned unit still carries its last order: keep that order in the history before the
  // link moves to this one (T-136, spec m3-inventory Q-TRK-5).
  const previous = await context.tx
    .select({ id: stockSerial.id, orderLineId: stockSerial.orderLineId })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        eq(stockSerial.skuId, input.skuId),
        inArray(stockSerial.serial, input.serials),
        isNotNull(stockSerial.orderLineId),
      ),
    );
  if (previous.length > 0)
    await context.tx.insert(stockSerialHistory).values(
      previous.map(unit => ({
        businessId: context.businessId,
        stockSerialId: unit.id,
        fromOrderLineId: unit.orderLineId as string,
        toOrderLineId: input.orderLineId,
      })),
    );

  const effectiveDate = todayIn();
  const locationId = await defaultLocationId(context);
  for (let index = 0; index < input.serials.length; index += 1) {
    const value = await valueOutflow(context, input.skuId, 1);
    await context.tx.insert(stockMovement).values({
      businessId: context.businessId,
      skuId: input.skuId,
      locationId,
      orderLineId: input.orderLineId,
      movementType: 'sale',
      quantity: -1,
      effectiveDate,
      createdBy: context.userId,
      value,
    });
    await addStockValue(context, input.skuId, value);
  }

  const unitIds = await unitIdsOf(context, input.skuId, input.serials);
  await context.tx
    .update(stockSerial)
    .set({
      status: 'sold',
      orderLineId: input.orderLineId,
      soldOn: effectiveDate,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(stockSerial.id, unitIds),
      ),
    );
};

// Takes back up to `count` sold units of an order line when it is cancelled before shipment
// (Q-STK-5): they are in stock again and no longer linked to the line. Returns how many.
export const releaseSerialsOf = async (
  context: Context,
  orderLineId: string,
  skuId: string,
  count: number,
) => {
  if (count <= 0) return 0;
  const sold = await context.tx
    .select({ id: stockSerial.id })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        eq(stockSerial.orderLineId, orderLineId),
        eq(stockSerial.skuId, skuId),
        eq(stockSerial.status, 'sold'),
      ),
    )
    .limit(count);
  if (sold.length === 0) return 0;
  await context.tx
    .update(stockSerial)
    .set({
      status: 'in_stock',
      orderLineId: null,
      soldOn: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(
          stockSerial.id,
          sold.map(row => row.id),
        ),
      ),
    );
  return sold.length;
};

export type SerialLookup = {
  serial: string;
  status: string;
  productName: string;
  receivedOn: string;
  soldOn: string | null;
  orderNumber: string | null;
  orderLineId: string | null;
};

// Where one serial came from, when, and which order sold it (Q-TRK-5). Null when the Business
// holds no such serial.
export const lookupSerial = async (
  context: Context,
  serial: string,
): Promise<SerialLookup | null> => {
  const [unit] = await context.tx
    .select({
      serial: stockSerial.serial,
      status: stockSerial.status,
      receivedOn: stockSerial.receivedOn,
      soldOn: stockSerial.soldOn,
      orderLineId: stockSerial.orderLineId,
      productName: product.name,
    })
    .from(stockSerial)
    .innerJoin(
      sku,
      and(
        eq(sku.businessId, stockSerial.businessId),
        eq(sku.id, stockSerial.skuId),
      ),
    )
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        eq(stockSerial.serial, serial),
      ),
    )
    .limit(1);
  if (!unit) return null;

  const [order] = unit.orderLineId
    ? await context.tx
        .select({ orderNumber: salesOrder.platformOrderId })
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
            eq(orderLine.businessId, context.businessId),
            eq(orderLine.id, unit.orderLineId),
          ),
        )
        .limit(1)
    : [];

  return {
    serial: unit.serial,
    status: unit.status,
    productName: unit.productName,
    receivedOn: unit.receivedOn,
    soldOn: unit.soldOn,
    orderNumber: order?.orderNumber ?? null,
    orderLineId: unit.orderLineId,
  };
};

// Settles the exact serials of a return (Q-STK-5, Q-TRK-5). Each serial must be sold on this
// order line; then it is set to Sellable or Damaged. A serial item needs one serial per
// returned unit; a non-serial item takes none.
export const settleReturnSerials = async (
  context: Context,
  input: {
    orderLineId: string;
    skuId: string;
    quantity: number;
    choice: 'sellable' | 'damaged';
    serials: string[];
  },
) => {
  const mode = await trackingModeOfSku(context, input.skuId);
  if (mode !== 'serial') {
    if (input.serials.length > 0)
      throw new SerialError(422, 'serials_not_expected');
    return;
  }
  const entry = checkSerialEntry(input.serials, input.quantity);
  if (!entry.ok) throw new SerialError(422, entry.reason);

  // Same lock order as assignSerials: the order line first, then its serial rows.
  await lockOrderLine(context, input.orderLineId);
  const units = await context.tx
    .select({
      serial: stockSerial.serial,
      skuId: stockSerial.skuId,
      status: stockSerial.status,
      orderLineId: stockSerial.orderLineId,
    })
    .from(stockSerial)
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(stockSerial.serial, input.serials),
      ),
    )
    .for('update');
  // A unit sold on this line, or a unit still in stock when the line has units left to assign
  // (the order never got its serials, design T-136 round 4).
  const unitOfSerial = (serial: string) =>
    units.find(unit => unit.serial === serial && unit.skuId === input.skuId);
  const soldOnThisLine = (serial: string) =>
    unitOfSerial(serial)?.status === 'sold' &&
    unitOfSerial(serial)?.orderLineId === input.orderLineId;
  const inStockSerials = input.serials.filter(
    serial => unitOfSerial(serial)?.status === 'in_stock',
  );
  const allowed = input.serials.every(
    serial => soldOnThisLine(serial) || inStockSerials.includes(serial),
  );
  if (!allowed) throw new SerialError(409, 'serial_not_on_order');
  if (inStockSerials.length > 0) {
    const left = await unassignedUnitsOf(
      context,
      input.orderLineId,
      input.skuId,
    );
    if (inStockSerials.length > left)
      throw new SerialError(409, 'serial_not_on_order');
    const linkIds = await unitIdsOf(context, input.skuId, inStockSerials);
    await context.tx
      .update(stockSerial)
      .set({ orderLineId: input.orderLineId, updatedAt: new Date() })
      .where(
        and(
          eq(stockSerial.businessId, context.businessId),
          inArray(stockSerial.id, linkIds),
        ),
      );
  }

  const returnIds = await unitIdsOf(context, input.skuId, input.serials);
  await context.tx
    .update(stockSerial)
    .set({
      status:
        input.choice === 'sellable' ? 'returned_sellable' : 'returned_damaged',
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(stockSerial.businessId, context.businessId),
        inArray(stockSerial.id, returnIds),
      ),
    );
};

// Order lines still missing serials (Q-TRK-5): every serial item a live order needs, with the
// units not yet assigned. Lines with nothing missing are left out. Read for the Inventory tab.
export type WaitingSerialLine = {
  orderLineId: string;
  skuId: string;
  orderNumber: string;
  productName: string;
  skuCode: string;
  unassigned: number;
};

export const listWaitingSerialLines = async (
  context: Context,
): Promise<WaitingSerialLine[]> => {
  const needs = await context.tx
    .select({
      orderLineId: orderLine.id,
      skuId: sku.id,
      orderNumber: salesOrder.platformOrderId,
      productName: product.name,
      skuCode: sku.code,
      lineQuantity: orderLine.quantity,
      componentQuantity: listingComponent.quantity,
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
        eq(listing.businessId, orderLine.businessId),
        eq(listing.shopId, salesOrder.shopId),
        eq(listing.platformSkuId, orderLine.sku),
        eq(listing.status, LISTING_STATUS_LINKED),
      ),
    )
    .innerJoin(
      listingComponent,
      and(
        eq(listingComponent.businessId, listing.businessId),
        eq(listingComponent.listingId, listing.id),
      ),
    )
    .innerJoin(
      sku,
      and(
        eq(sku.businessId, listingComponent.businessId),
        eq(sku.id, listingComponent.skuId),
      ),
    )
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(
      and(
        eq(orderLine.businessId, context.businessId),
        eq(product.trackingMode, 'serial'),
        needsSerialsFilter,
      ),
    );
  if (needs.length === 0) return [];

  const linked = await context.tx
    .select({
      orderLineId: stockSerial.orderLineId,
      skuId: stockSerial.skuId,
      units: sql<number>`count(*)::int`,
    })
    .from(stockSerial)
    .where(eq(stockSerial.businessId, context.businessId))
    .groupBy(stockSerial.orderLineId, stockSerial.skuId);
  const linkedBy = new Map(
    linked.map(row => [`${row.orderLineId}|${row.skuId}`, row.units]),
  );

  return needs.flatMap(row => {
    const required = row.componentQuantity * row.lineQuantity;
    const unassigned =
      required - (linkedBy.get(`${row.orderLineId}|${row.skuId}`) ?? 0);
    if (unassigned <= 0) return [];
    return [
      {
        orderLineId: row.orderLineId,
        skuId: row.skuId,
        orderNumber: row.orderNumber,
        productName: row.productName,
        skuCode: row.skuCode,
        unassigned,
      },
    ];
  });
};

export const listWaitingSerialLinesFor = (
  db: TenantDatabase,
  scope: BusinessScope,
) => withBusiness(db, scope, context => listWaitingSerialLines(context));

// The entry points the API calls: each runs in the Business of the caller (RLS applies).
export const lookupSerialFor = (
  db: TenantDatabase,
  scope: BusinessScope,
  serial: string,
) => withBusiness(db, scope, context => lookupSerial(context, serial));

export const assignSerialsFor = (
  db: TenantDatabase,
  scope: BusinessScope,
  orderLineId: string,
  input: { skuId: string; serials: string[] },
) =>
  withBusiness(db, scope, context =>
    assignSerials(context, { orderLineId, ...input }),
  );

// Whether the Business has a product that tracks serials, so the serial box is shown (T-136).
export const hasSerialProductsFor = (
  db: TenantDatabase,
  scope: BusinessScope,
) =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const rows = await tx
      .select({ id: product.id })
      .from(product)
      .where(
        and(
          eq(product.businessId, businessId),
          eq(product.trackingMode, 'serial'),
        ),
      )
      .limit(1);
    return rows.length > 0;
  });
