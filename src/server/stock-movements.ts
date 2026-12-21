import 'server-only';

import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  OTHER_REASON,
  type StockMovementReason,
  type StockMovementType,
} from '@/constants';
import {
  manualMovementInputSchema,
  type LotDetails,
  type ManualMovementInput,
} from '@/schemas';
import type { BusinessScope, StockMovementView } from '@/types';
import { costOfLeaving, generateLotCode, priceUnits } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { revalueOnReceipt } from './unit-cost-estimate';
import {
  orderLine,
  product,
  salesOrder,
  sku,
  stockLocation,
  stockLot,
  stockMovement,
} from './database/tables';
import { isAdmin } from './module-access';
import { allocateOutflowIn, appToday } from './lot-stock';

// Stock movements (T-72, spec m3-inventory Q-STK-1, Q-STK-2, Q-STK-4). Every function runs
// inside `withBusiness`, so it only sees the caller's Business. Posting and reversing are
// Admin only (checked here, not only in the route). Rows are never updated or deleted.

export class StockMovementError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'StockMovementError';
  }
}

type Row = typeof stockMovement.$inferSelect;

const toView = (row: Row): StockMovementView => ({
  id: row.id,
  skuId: row.skuId,
  movementType: row.movementType as StockMovementType,
  quantity: row.quantity,
  reasonCode: row.reasonCode,
  note: row.note,
  effectiveDate: row.effectiveDate,
  reversesMovementId: row.reversesMovementId,
  createdBy: row.createdBy,
  createdAt: row.createdAt.toISOString(),
});

// Today's date in local time, the day a movement takes effect by default (design Q11).
const localToday = (now: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const requireAdmin = async (context: BusinessContext) => {
  if (!(await isAdmin(context)))
    throw new StockMovementError(403, 'Only an Admin can change stock');
};

// The Business's default location, created when it is missing (Q-STK-1).
export const defaultLocationId = async (context: BusinessContext) => {
  const [existing] = await context.tx
    .select({ id: stockLocation.id })
    .from(stockLocation)
    .where(
      and(
        eq(stockLocation.businessId, context.businessId),
        eq(stockLocation.isDefault, true),
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [created] = await context.tx
    .insert(stockLocation)
    .values({
      businessId: context.businessId,
      name: 'Default',
      isDefault: true,
    })
    .returning({ id: stockLocation.id });
  return created.id;
};

// The sum of the ledger lines of one item: the stock figure (Q-STK-2).
export const stockIn = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.skuId, skuId),
      ),
    );
  return Number(row?.total ?? 0);
};

// Units of open orders (not yet shipped) still to be deducted from the shelf count
// (spec m3-inventory Q-STK-4): their sale lines, of orders in the `to_ship` status.
const openOrderUnits = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .innerJoin(
      orderLine,
      and(
        eq(orderLine.businessId, stockMovement.businessId),
        eq(orderLine.id, stockMovement.orderLineId),
      ),
    )
    .innerJoin(
      salesOrder,
      and(
        eq(salesOrder.businessId, orderLine.businessId),
        eq(salesOrder.id, orderLine.salesOrderId),
      ),
    )
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.skuId, skuId),
        eq(stockMovement.movementType, 'sale'),
        eq(salesOrder.status, 'to_ship'),
      ),
    );
  return -Number(row?.total ?? 0);
};

const requireSku = async (context: BusinessContext, skuId: string) => {
  const [found] = await context.tx
    .select({ id: sku.id })
    .from(sku)
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .limit(1);
  if (!found) throw new StockMovementError(404, 'Item not found');
};

export const insertLine = async (
  context: BusinessContext,
  line: {
    skuId: string;
    movementType: StockMovementType;
    quantity: number;
    reasonCode: StockMovementReason | null;
    note: string | null;
    effectiveDate: string;
    reversesMovementId: string | null;
    lotId?: string | null;
    value?: number | null;
  },
) => {
  const locationId = await defaultLocationId(context);
  const [row] = await context.tx
    .insert(stockMovement)
    .values({
      businessId: context.businessId,
      locationId,
      createdBy: context.userId,
      lotId: null,
      ...line,
    })
    .returning();
  return toView(row);
};

// The item's stock value, read under a row lock so one posting changes it at a time (T-79).
const lockedStockValue = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({ stockValue: sku.stockValue })
    .from(sku)
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .for('update');
  return Number(row?.stockValue ?? 0);
};

// Adds a change (signed, whole VND) to the stock value of an item.
export const addStockValue = async (
  context: BusinessContext,
  skuId: string,
  change: number,
) => {
  await context.tx
    .update(sku)
    .set({ stockValue: sql`${sku.stockValue} + ${change}` })
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));
};

// The signed value of units that leave an item (sale, damage, issue, Q-ANL-1, P-VAL-1). They
// take the average cost by the spec rounding rule. Only priced stock carries value: units
// beyond it leave with none (P-VAL-4). The caller books the value with its line.
export const valueOutflow = async (
  context: BusinessContext,
  skuId: string,
  leaving: number,
): Promise<number> => {
  const stockValue = await lockedStockValue(context, skuId);
  const onHand = await stockIn(context, skuId);
  const priced = Math.min(leaving, Math.max(0, onHand));
  if (priced <= 0) return 0;
  return -costOfLeaving(stockValue, onHand, priced);
};

// The value of units that come back to stock from an order line (cancelled or returned,
// P-VAL-1): the cost they left at, from the net sales of that line at the average.
export const valueOfReturnedUnits = async (
  context: BusinessContext,
  orderLineId: string,
  skuId: string,
  units: number,
): Promise<number> => {
  const [row] = await context.tx
    .select({
      value: sql<string>`coalesce(sum(${stockMovement.value}), 0)::bigint`,
      quantity: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.orderLineId, orderLineId),
        eq(stockMovement.skuId, skuId),
        inArray(stockMovement.movementType, ['sale', 'cancel_restock']),
      ),
    );
  const soldValue = -Number(row?.value ?? 0);
  const soldQuantity = -Number(row?.quantity ?? 0);
  if (soldQuantity <= 0 || units <= 0) return 0;
  return priceUnits(soldValue, Math.min(units, soldQuantity), soldQuantity);
};

// Books the units a line adds to the item: its value, or units with no cost yet when the
// value is null (opening stock and manual gains, P-VAL-3).
export const postLineValue = async (
  context: BusinessContext,
  skuId: string,
  quantity: number,
  value: number | null,
) => {
  if (value !== null) {
    await addStockValue(context, skuId, value);
    return;
  }
  if (quantity === 0) return;
  await context.tx
    .update(sku)
    .set({
      unpricedQuantity: sql`greatest(${sku.unpricedQuantity} + ${quantity}, 0)`,
    })
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));
};

// Whether the product of an item is tracked by lot (T-67, Q-TRK-1).
export const isLotTracked = async (context: BusinessContext, skuId: string) => {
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
  return row?.trackingMode === 'lot';
};

// The lot a receipt goes into (T-67, Q-TRK-2). A lot code is matched ignoring case; a new
// code creates the lot, and a blank one is generated from the receiving day.
// A receipt at a different unit cost than its lot creates its own lot, so each lot has one
// cost (T-27, spec Q-ANL-1). A lot with no cost yet takes the first priced receipt (P-VAL-3).
export const receiveIntoLot = async (
  context: BusinessContext,
  skuId: string,
  lot: LotDetails,
  receivedOn: string,
  unitCost: number | null = null,
): Promise<string> => {
  const lotCode = lot.lotCode || generateLotCode(receivedOn);
  const [existing] = await context.tx
    .select({
      id: stockLot.id,
      expiresOn: stockLot.expiresOn,
      unitCost: stockLot.unitCost,
    })
    .from(stockLot)
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        eq(stockLot.skuId, skuId),
        sql`lower(${stockLot.lotCode}) = lower(${lotCode})`,
      ),
    )
    .limit(1);
  if (existing) {
    if (existing.expiresOn !== lot.expiresOn)
      throw new StockMovementError(400, 'This lot has another expiry date');
    if (unitCost === null || existing.unitCost === unitCost) return existing.id;
    if (existing.unitCost === null) {
      await context.tx
        .update(stockLot)
        .set({ unitCost })
        .where(
          and(
            eq(stockLot.businessId, context.businessId),
            eq(stockLot.id, existing.id),
          ),
        );
      return existing.id;
    }
    return createLotAtCost(context, skuId, lot, lotCode, unitCost);
  }
  return createLotAtCost(context, skuId, lot, lotCode, unitCost);
};

// A new lot for a receipt at another cost: the first free code of `<code>-2`, `<code>-3`, ...
const createLotAtCost = async (
  context: BusinessContext,
  skuId: string,
  lot: LotDetails,
  lotCode: string,
  unitCost: number | null,
): Promise<string> => {
  let code = lotCode;
  for (let suffix = 2; ; suffix += 1) {
    const [taken] = await context.tx
      .select({ id: stockLot.id })
      .from(stockLot)
      .where(
        and(
          eq(stockLot.businessId, context.businessId),
          eq(stockLot.skuId, skuId),
          sql`lower(${stockLot.lotCode}) = lower(${code})`,
        ),
      )
      .limit(1);
    if (!taken) break;
    code = `${lotCode}-${suffix}`;
  }
  const [created] = await context.tx
    .insert(stockLot)
    .values({
      businessId: context.businessId,
      skuId,
      lotCode: code,
      expiresOn: lot.expiresOn,
      manufacturedOn: lot.manufacturedOn ?? null,
      unitCost,
    })
    .returning({ id: stockLot.id });
  return created.id;
};

// Posts an outflow of a lot-tracked item from the lots it leaves from, soonest expiry first
// (T-68, Q-TRK-3). One line per lot; a part no unexpired lot covers is posted without a lot.
// Returns the first line posted.
const postLotOutflow = async (
  context: BusinessContext,
  skuId: string,
  movementType: StockMovementType,
  outflow: {
    quantity: number;
    reasonCode: StockMovementReason | null;
    note: string | null;
  },
): Promise<StockMovementView> => {
  const plan = await allocateOutflowIn(
    context,
    skuId,
    outflow.quantity,
    appToday(),
  );
  const pieces: { lotId: string | null; quantity: number }[] = [
    ...plan.allocations,
    ...(plan.shortfall > 0 ? [{ lotId: null, quantity: plan.shortfall }] : []),
  ];
  let first: StockMovementView | undefined;
  for (const piece of pieces) {
    const value = await valueOutflow(context, skuId, piece.quantity);
    const line = await insertLine(context, {
      skuId,
      movementType,
      quantity: -piece.quantity,
      reasonCode: outflow.reasonCode,
      note: outflow.note,
      effectiveDate: appToday(),
      reversesMovementId: null,
      lotId: piece.lotId,
      value,
    });
    await postLineValue(context, skuId, -piece.quantity, value);
    first ??= line;
  }
  if (!first) throw new StockMovementError(400, 'Nothing to post');
  return first;
};

// A count or an adjustment of one lot of a lot-tracked item (T-68, design C4). The Admin names
// the lot; a count posts the difference between the figure counted and that lot's balance, and an
// adjustment posts its signed quantity. Only that lot changes.
const postLotCorrection = async (
  context: BusinessContext,
  parsed: ManualMovementInput,
): Promise<StockMovementView> => {
  if (!parsed.lotId) throw new StockMovementError(400, 'Choose the lot');
  const [lot] = await context.tx
    .select({ id: stockLot.id })
    .from(stockLot)
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        eq(stockLot.skuId, parsed.skuId),
        eq(stockLot.id, parsed.lotId),
      ),
    )
    .limit(1);
  if (!lot) throw new StockMovementError(404, 'Lot not found');

  const [row] = await context.tx
    .select({
      balance: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.lotId, parsed.lotId),
      ),
    );
  const balance = Number(row?.balance ?? 0);
  const quantity =
    parsed.movementType === 'count'
      ? parsed.quantity - balance
      : parsed.quantity;
  const value =
    quantity < 0 ? await valueOutflow(context, parsed.skuId, -quantity) : null;
  const line = await insertLine(context, {
    skuId: parsed.skuId,
    movementType: parsed.movementType,
    quantity,
    reasonCode: parsed.reasonCode ?? null,
    note: parsed.note ?? null,
    effectiveDate: parsed.effectiveDate,
    reversesMovementId: null,
    lotId: parsed.lotId,
    value,
  });
  await postLineValue(context, parsed.skuId, quantity, value);
  return line;
};

// The Admin posts a movement entered by hand. A count is stored as the difference to the
// figure on hand, so the stock figure stays the plain sum of its lines (Q-STK-2, Q-STK-4).
// The manual movement inside a transaction the caller already holds (bulk entry, T-74), so a
// batch of counts is one transaction and can lock its items first.
export const postManualMovementIn = async (
  context: BusinessContext,
  input: ManualMovementInput,
): Promise<StockMovementView> => {
  await requireAdmin(context);
  const parsed = manualMovementInputSchema.parse(input);
  await requireSku(context, parsed.skuId);
  const lotTracked = await isLotTracked(context, parsed.skuId);
  if (parsed.lot && !lotTracked)
    throw new StockMovementError(400, 'This product is not tracked by lot');
  if (lotTracked && parsed.movementType === 'receipt' && !parsed.lot)
    throw new StockMovementError(400, 'Enter the lot and its expiry date');

  if (
    lotTracked &&
    (parsed.movementType === 'count' || parsed.movementType === 'adjustment')
  ) {
    // A count may enter a lot that does not exist yet: the lot is created first, and its
    // balance is zero, so the count posts the whole figure counted (T-68).
    if (parsed.movementType === 'count' && parsed.lot && !parsed.lotId) {
      const lotId = await receiveIntoLot(
        context,
        parsed.skuId,
        parsed.lot,
        parsed.effectiveDate,
      );
      return postLotCorrection(context, { ...parsed, lotId });
    }
    return postLotCorrection(context, parsed);
  }

  const quantity =
    parsed.movementType === 'count'
      ? parsed.quantity -
        (await openOrderUnits(context, parsed.skuId)) -
        (await stockIn(context, parsed.skuId))
      : parsed.quantity;
  const lotId = parsed.lot
    ? await receiveIntoLot(
        context,
        parsed.skuId,
        parsed.lot,
        parsed.effectiveDate,
        parsed.unitCost ?? null,
      )
    : null;

  if (
    lotTracked &&
    quantity < 0 &&
    (parsed.movementType === 'damage' || parsed.movementType === 'other_issue')
  )
    return postLotOutflow(context, parsed.skuId, parsed.movementType, {
      quantity: -quantity,
      reasonCode: parsed.reasonCode ?? null,
      note: parsed.note ?? null,
    });

  // The first receipt of an item with an estimate revalues the units it carried (T-157).
  if (parsed.movementType === 'receipt' && parsed.unitCost !== undefined)
    await revalueOnReceipt(context, {
      skuId: parsed.skuId,
      unitCost: parsed.unitCost,
      effectiveDate: parsed.effectiveDate,
    });

  // A receipt is valued at its unit cost (T-27); an outflow at the average.
  const value =
    parsed.movementType === 'receipt' && parsed.unitCost !== undefined
      ? quantity * parsed.unitCost
      : quantity < 0
        ? await valueOutflow(context, parsed.skuId, -quantity)
        : null;
  const line = await insertLine(context, {
    skuId: parsed.skuId,
    movementType: parsed.movementType,
    quantity,
    reasonCode: parsed.reasonCode ?? null,
    note: parsed.note ?? null,
    effectiveDate: parsed.effectiveDate,
    reversesMovementId: null,
    lotId,
    value,
  });
  await postLineValue(context, parsed.skuId, quantity, value);
  return line;
};

export const postManualMovement = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ManualMovementInput,
): Promise<StockMovementView> =>
  withBusiness(db, scope, context => postManualMovementIn(context, input));

// A mistake is fixed with an opposite line that points at the original (Q-STK-2). A line
// can be reversed once, and a reversal line cannot be reversed.
export const reverseMovement = (
  db: TenantDatabase,
  scope: BusinessScope,
  movementId: string,
  reason: { reasonCode: StockMovementReason; note?: string },
): Promise<StockMovementView> =>
  withBusiness(db, scope, async context => {
    await requireAdmin(context);
    if (reason.reasonCode === OTHER_REASON && !reason.note?.trim())
      throw new StockMovementError(400, 'Add a note for "Other"');

    const [original] = await context.tx
      .select()
      .from(stockMovement)
      .where(
        and(
          eq(stockMovement.businessId, context.businessId),
          eq(stockMovement.id, movementId),
        ),
      )
      .limit(1);
    if (!original) throw new StockMovementError(404, 'Movement not found');
    if (original.reversesMovementId)
      throw new StockMovementError(409, 'A reversal cannot be reversed');

    const [already] = await context.tx
      .select({ id: stockMovement.id })
      .from(stockMovement)
      .where(
        and(
          eq(stockMovement.businessId, context.businessId),
          eq(stockMovement.reversesMovementId, movementId),
        ),
      )
      .limit(1);
    if (already) throw new StockMovementError(409, 'Already reversed');

    // The reversal takes back the value the original line carried (P-VAL-1).
    const value = original.value === null ? null : -original.value;
    const line = await insertLine(context, {
      skuId: original.skuId,
      movementType: 'adjustment',
      quantity: -original.quantity,
      reasonCode: reason.reasonCode,
      note: reason.note?.trim() || null,
      effectiveDate: localToday(new Date()),
      reversesMovementId: movementId,
      lotId: original.lotId,
      value,
    });
    await postLineValue(context, original.skuId, -original.quantity, value);
    return line;
  });

// The stock figure of one item (the sum of its lines). Read by any member who can read
// the Business; it is never negative on screen (see utils/stock).
export const stockFor = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
): Promise<number> =>
  withBusiness(db, scope, context => stockIn(context, skuId));

// The movement history of one item, newest effective date first (Q-ANL history).
export const listMovements = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
): Promise<StockMovementView[]> =>
  withBusiness(db, scope, async context => {
    const rows = await context.tx
      .select()
      .from(stockMovement)
      .where(
        and(
          eq(stockMovement.businessId, context.businessId),
          eq(stockMovement.skuId, skuId),
        ),
      )
      .orderBy(
        desc(stockMovement.effectiveDate),
        desc(stockMovement.createdAt),
      );
    return rows.map(toView);
  });
