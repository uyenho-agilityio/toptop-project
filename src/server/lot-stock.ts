import 'server-only';

import { and, eq, gte, inArray, isNotNull, lt, lte, sql } from 'drizzle-orm';
import { APP_TIME_ZONE } from '@/constants';
import {
  lotOutflowValue,
  planLotAllocation,
  shortfallValue,
  type LotAllocationPlan,
} from '@/utils';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { sku, stockLot, stockMovement } from './database/tables';
import {
  insertLine,
  isLotTracked,
  postLineValue,
  stockIn,
  valueOutflow,
} from './stock-movements';

// Expired lots (T-68, spec m3-inventory Q-TRK-3). A lot whose expiry date is before today is
// written off: its remaining balance leaves the stock as a damage line with reason "expired",
// dated the expiry day and pointing at the lot. The write-off runs inside the same transaction
// as the read or posting that needs it, so it happens once and never twice.

// Today as `yyyy-mm-dd` in the app's calendar (APP_TIME_ZONE, Q-FND-5).
export const appToday = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: APP_TIME_ZONE }).format(now);

// Writes off every expired lot of one item that still holds a balance. The item's row is locked
// first, as every posting on the item locks it (T-79), so two reads or a read and a sale cannot
// both see the same balance and write it off twice.
export const writeOffExpiredIn = async (
  context: BusinessContext,
  skuId: string,
  today: string,
): Promise<void> => {
  await context.tx
    .select({ id: sku.id })
    .from(sku)
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .for('update');
  const expired = await context.tx
    .select({
      id: stockLot.id,
      expiresOn: stockLot.expiresOn,
      balance: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockLot)
    .leftJoin(
      stockMovement,
      and(
        eq(stockMovement.businessId, stockLot.businessId),
        eq(stockMovement.lotId, stockLot.id),
      ),
    )
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        eq(stockLot.skuId, skuId),
        lt(stockLot.expiresOn, today),
      ),
    )
    .groupBy(stockLot.id, stockLot.expiresOn)
    .orderBy(stockLot.expiresOn, stockLot.id);

  for (const lot of expired) {
    const balance = Number(lot.balance);
    if (balance <= 0) continue;
    const value = await valueOutflow(context, skuId, balance);
    await insertLine(context, {
      skuId,
      movementType: 'damage',
      quantity: -balance,
      reasonCode: 'expired',
      note: null,
      effectiveDate: lot.expiresOn,
      reversesMovementId: null,
      lotId: lot.id,
      value,
    });
    await postLineValue(context, skuId, -balance, value);
  }
};

export const writeOffExpiredLots = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
  today: string = appToday(),
): Promise<void> =>
  withBusiness(db, scope, context => writeOffExpiredIn(context, skuId, today));

// The lots an outflow of `quantity` leaves from, soonest expiry first (T-68, Q-TRK-3). Expired
// lots are written off before the plan is made, so they are never picked. The caller posts one
// line per allocation and one lot-less line for any shortfall.
export const allocateOutflowIn = async (
  context: BusinessContext,
  skuId: string,
  quantity: number,
  today: string,
): Promise<LotAllocationPlan> => {
  await writeOffExpiredIn(context, skuId, today);
  const lots = await context.tx
    .select({
      id: stockLot.id,
      lotCode: stockLot.lotCode,
      expiresOn: stockLot.expiresOn,
      balance: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockLot)
    .leftJoin(
      stockMovement,
      and(
        eq(stockMovement.businessId, stockLot.businessId),
        eq(stockMovement.lotId, stockLot.id),
      ),
    )
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        eq(stockLot.skuId, skuId),
        gte(stockLot.expiresOn, today),
      ),
    )
    .groupBy(stockLot.id, stockLot.lotCode, stockLot.expiresOn);
  return planLotAllocation(
    lots.map(lot => ({ ...lot, balance: Number(lot.balance) })),
    quantity,
    today,
  );
};

export const allocateOutflow = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
  quantity: number,
  today: string = appToday(),
): Promise<LotAllocationPlan> =>
  withBusiness(db, scope, context =>
    allocateOutflowIn(context, skuId, quantity, today),
  );

export type LotPiece = { lotId: string | null; quantity: number };

// The unit cost a lot was received at, or null when the lot has no cost yet (T-27).
export const lotUnitCostOf = async (
  context: BusinessContext,
  lotId: string,
): Promise<number | null> => {
  const [row] = await context.tx
    .select({ unitCost: stockLot.unitCost })
    .from(stockLot)
    .where(
      and(eq(stockLot.businessId, context.businessId), eq(stockLot.id, lotId)),
    );
  return row?.unitCost ?? null;
};

// The unit cost of the latest receipt lot of an item that has one (P-VAL-4, Q-ANL-1, T-27).
export const latestLotCostOf = async (
  context: BusinessContext,
  skuId: string,
): Promise<number | null> => {
  const [row] = await context.tx
    .select({ unitCost: stockLot.unitCost })
    .from(stockLot)
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        eq(stockLot.skuId, skuId),
        isNotNull(stockLot.unitCost),
      ),
    )
    .orderBy(sql`${stockLot.createdAt} desc`)
    .limit(1);
  return row?.unitCost ?? null;
};

// The value of one piece leaving stock (T-27): a lot piece costs its lot; a shortfall of a
// lot-tracked item costs the latest receipt lot; a quantity-only item keeps the average.
// Null when the cost is not known yet.
export const saleValueOfPiece = async (
  context: BusinessContext,
  skuId: string,
  piece: LotPiece,
): Promise<number | null> => {
  if (piece.lotId) {
    const unitCost = await lotUnitCostOf(context, piece.lotId);
    return lotOutflowValue([{ quantity: piece.quantity, unitCost }]);
  }
  if (await isLotTracked(context, skuId)) {
    return shortfallValue(
      piece.quantity,
      await latestLotCostOf(context, skuId),
    );
  }
  // No stock on hand: nothing is priced, so the cost is unknown, not 0 (never a false 0).
  if ((await stockIn(context, skuId)) <= 0) return null;
  return valueOutflow(context, skuId, piece.quantity);
};

// The pieces a sale or damage of `quantity` leaves as: one lot-less piece for a quantity-tracked
// item, the FEFO allocation (plus a lot-less shortfall) for a lot-tracked one (T-68).
export const outflowPiecesIn = async (
  context: BusinessContext,
  skuId: string,
  quantity: number,
  today: string,
): Promise<LotPiece[]> => {
  if (!(await isLotTracked(context, skuId))) return [{ lotId: null, quantity }];
  const plan = await allocateOutflowIn(context, skuId, quantity, today);
  return [
    ...plan.allocations,
    ...(plan.shortfall > 0 ? [{ lotId: null, quantity: plan.shortfall }] : []),
  ];
};

// The pieces a cancellation restock of an order line goes back into (T-68, design C3): the lots
// the line was sold from, up to what each one gave, as long as the lot is still in date. Units
// that cannot go back to their lot come back lot-less, with a warning.
export const restockPiecesIn = async (
  context: BusinessContext,
  orderLineId: string,
  skuId: string,
  quantity: number,
  today: string,
): Promise<LotPiece[]> => {
  if (!(await isLotTracked(context, skuId))) return [{ lotId: null, quantity }];
  const sold = await lotTotalsOf(context, orderLineId, skuId, 'sale', -1);
  const back = await lotTotalsOf(
    context,
    orderLineId,
    skuId,
    'cancel_restock',
    1,
  );
  const lotIds = [...sold.keys()];
  if (lotIds.length === 0) return [{ lotId: null, quantity }];

  const lots = await context.tx
    .select({
      id: stockLot.id,
      lotCode: stockLot.lotCode,
      expiresOn: stockLot.expiresOn,
    })
    .from(stockLot)
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        inArray(stockLot.id, lotIds),
      ),
    );
  const balances = lots.map(lot => ({
    ...lot,
    balance: (sold.get(lot.id) ?? 0) - (back.get(lot.id) ?? 0),
  }));
  const plan = planLotAllocation(balances, quantity, today);
  return [
    ...plan.allocations,
    ...(plan.shortfall > 0 ? [{ lotId: null, quantity: plan.shortfall }] : []),
  ];
};

// Units per lot of one order line's lines of one movement type. `sign` turns a sale (negative)
// into a positive total and leaves a restock positive.
const lotTotalsOf = async (
  context: BusinessContext,
  orderLineId: string,
  skuId: string,
  movementType: 'sale' | 'cancel_restock',
  sign: 1 | -1,
): Promise<Map<string, number>> => {
  const rows = await context.tx
    .select({
      lotId: stockMovement.lotId,
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.skuId, skuId),
        eq(stockMovement.orderLineId, orderLineId),
        eq(stockMovement.movementType, movementType),
        isNotNull(stockMovement.lotId),
      ),
    )
    .groupBy(stockMovement.lotId);
  const totals = new Map<string, number>();
  for (const row of rows)
    if (row.lotId) totals.set(row.lotId, sign * Number(row.total));
  return totals;
};

// The items that hold stock in a lot dated on or before `until` and, unless `from` is null, on or
// after `from` (T-68, Q-TRK-3). Expired lots are not counted from `from`: they are written off on
// their next read.
const skusHoldingLotsIn = async (
  context: BusinessContext,
  from: string | null,
  until: string,
): Promise<Set<string>> => {
  const rows = await context.tx
    .select({
      skuId: stockLot.skuId,
      balance: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockLot)
    .leftJoin(
      stockMovement,
      and(
        eq(stockMovement.businessId, stockLot.businessId),
        eq(stockMovement.lotId, stockLot.id),
      ),
    )
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        from ? gte(stockLot.expiresOn, from) : undefined,
        lte(stockLot.expiresOn, until),
      ),
    )
    .groupBy(stockLot.id, stockLot.skuId);
  return new Set(
    rows.filter(row => Number(row.balance) > 0).map(row => row.skuId),
  );
};

// The number of items with stock in a lot expiring from today up to `warnDays` ahead (T-68).
export const expiringItemCountIn = async (
  context: BusinessContext,
  today: string,
  warnDays: number,
): Promise<number> =>
  (await skusHoldingLotsIn(context, today, addDays(today, warnDays))).size;

// The items with stock in a lot that expires within `warnDays` or has already expired (T-68).
// The inventory list marks their rows.
export const expiringSkuIdsIn = async (
  context: BusinessContext,
  today: string,
  warnDays: number,
): Promise<Set<string>> =>
  skusHoldingLotsIn(context, null, addDays(today, warnDays));

export const expiringSkuIds = (
  db: TenantDatabase,
  scope: BusinessScope,
  today: string,
  warnDays: number,
): Promise<string[]> =>
  withBusiness(db, scope, async context => [
    ...(await expiringSkuIdsIn(context, today, warnDays)),
  ]);

export const expiringItemCount = (
  db: TenantDatabase,
  scope: BusinessScope,
  today: string,
  warnDays: number,
): Promise<number> =>
  withBusiness(db, scope, context =>
    expiringItemCountIn(context, today, warnDays),
  );

// The calendar day `days` after a `yyyy-mm-dd` date.
const addDays = (date: string, days: number) => {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};
