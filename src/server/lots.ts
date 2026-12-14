import 'server-only';

import { and, eq, isNotNull, sql } from 'drizzle-orm';
import {
  SERIAL_STOCK_BLOCKED_REASON,
  SPLIT_STOCK_FIRST_REASON,
  type TrackingMode,
} from '@/constants';
import { lotInputSchema, type LotInput } from '@/schemas';
import { generateLotCode } from '@/utils';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { product, sku, stockLot, stockMovement } from './database/tables';
import { isAdmin } from './module-access';
import { defaultLocationId, stockIn } from './stock-movements';
import { appToday, writeOffExpiredIn } from './lot-stock';

// Lots of a lot-tracked product (T-67, spec m3-inventory Q-TRK-2, Q-TRK-4, P-STK-3). Every
// function runs inside `withBusiness`, so it only sees the caller's Business. Splitting and
// changing the tracking mode are Admin only. A lot's quantity is the sum of the ledger
// lines that point at it; a split appends `lot_split` lines whose total is zero, so the
// stock figure and the earlier lines do not change.

export class LotError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly reason?: string,
  ) {
    super(message);
    this.name = 'LotError';
  }
}

export type LotView = {
  id: string;
  lotCode: string;
  expiresOn: string;
  manufacturedOn: string | null;
  quantity: number;
};

// Today's date in local time as `yyyy-mm-dd`, the day a split takes effect (as in T-72).
const localToday = () => new Date().toLocaleDateString('sv-SE');

const requireAdmin = async (context: BusinessContext) => {
  if (!(await isAdmin(context)))
    throw new LotError(403, 'Only an Admin can change lots');
};

const requireSku = async (context: BusinessContext, skuId: string) => {
  const [found] = await context.tx
    .select({ id: sku.id })
    .from(sku)
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .limit(1);
  if (!found) throw new LotError(404, 'Item not found');
};

// The lots of one item with the quantity each one holds, earliest expiry first.
const listLotsIn = async (context: BusinessContext, skuId: string) => {
  const rows = await context.tx
    .select({
      id: stockLot.id,
      lotCode: stockLot.lotCode,
      expiresOn: stockLot.expiresOn,
      manufacturedOn: stockLot.manufacturedOn,
      quantity: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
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
      ),
    )
    .groupBy(stockLot.id)
    .orderBy(stockLot.expiresOn, stockLot.lotCode);
  return rows.map(row => ({ ...row, quantity: Number(row.quantity) }));
};

// The lots of one item, for the lot list and the split form (T-67).
export const listLots = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
): Promise<LotView[]> =>
  withBusiness(db, scope, async context => {
    await requireSku(context, skuId);
    await writeOffExpiredIn(context, skuId, appToday());
    return listLotsIn(context, skuId);
  });

const insertLine = async (
  context: BusinessContext,
  line: {
    skuId: string;
    lotId: string | null;
    quantity: number;
    effectiveDate: string;
  },
) => {
  const locationId = await defaultLocationId(context);
  await context.tx.insert(stockMovement).values({
    businessId: context.businessId,
    skuId: line.skuId,
    locationId,
    movementType: 'lot_split',
    quantity: line.quantity,
    lotId: line.lotId,
    effectiveDate: line.effectiveDate,
    reasonCode: null,
    note: null,
    reversesMovementId: null,
    createdBy: context.userId,
  });
};

// Splits the stock on hand of one item into lots (Q-TRK-4, P-STK-3). The lots must add up
// to the stock on hand; a blank code is generated from the day of the split.
export const splitStockIntoLots = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
  lots: LotInput[],
): Promise<LotView[]> =>
  withBusiness(db, scope, async context => {
    await requireAdmin(context);
    await requireSku(context, skuId);
    const parsed = lots.map(lot => lotInputSchema.parse(lot));
    const onHand = await stockIn(context, skuId);
    const total = parsed.reduce((sum, lot) => sum + lot.quantity, 0);
    if (total !== onHand)
      throw new LotError(
        400,
        'Lot quantities must add up to the stock on hand',
      );

    const today = localToday();
    for (const lot of parsed) {
      const [created] = await context.tx
        .insert(stockLot)
        .values({
          businessId: context.businessId,
          skuId,
          lotCode: lot.lotCode || generateLotCode(today),
          expiresOn: lot.expiresOn,
          manufacturedOn: lot.manufacturedOn ?? null,
        })
        .returning({ id: stockLot.id });
      await insertLine(context, {
        skuId,
        lotId: created.id,
        quantity: lot.quantity,
        effectiveDate: today,
      });
    }
    if (onHand !== 0)
      await insertLine(context, {
        skuId,
        lotId: null,
        quantity: -onHand,
        effectiveDate: today,
      });
    return listLotsIn(context, skuId);
  });

// Checks a tracking mode change before the product is saved (P-STK-3, Q-TRK-4). Changing
// to lot needs the stock on hand split into lots; changing to serial needs serials, which
// T-136 adds, so it is refused while stock is on hand.
export const assertModeChangeIn = async (
  context: BusinessContext,
  productId: string,
  mode: TrackingMode,
): Promise<void> => {
  await requireAdmin(context);
  const [owner] = await context.tx
    .select({ id: product.id })
    .from(product)
    .where(
      and(
        eq(product.businessId, context.businessId),
        eq(product.id, productId),
      ),
    )
    .limit(1);
  if (!owner) throw new LotError(404, 'Product not found');

  const skus = await context.tx
    .select({ id: sku.id })
    .from(sku)
    .where(
      and(eq(sku.businessId, context.businessId), eq(sku.productId, productId)),
    );
  for (const item of skus) {
    const onHand = await stockIn(context, item.id);
    if (onHand <= 0) continue;
    if (mode === 'serial')
      throw new LotError(
        409,
        'Serial entry is needed for the stock on hand (T-136)',
        SERIAL_STOCK_BLOCKED_REASON,
      );
    if (mode === 'lot') {
      const [lotted] = await context.tx
        .select({
          total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
        })
        .from(stockMovement)
        .where(
          and(
            eq(stockMovement.businessId, context.businessId),
            eq(stockMovement.skuId, item.id),
            isNotNull(stockMovement.lotId),
          ),
        );
      if (Number(lotted?.total ?? 0) !== onHand)
        throw new LotError(
          409,
          'Split the stock on hand into lots first',
          SPLIT_STOCK_FIRST_REASON,
        );
    }
  }
};

export const assertTrackingModeChange = (
  db: TenantDatabase,
  scope: BusinessScope,
  productId: string,
  mode: TrackingMode,
): Promise<void> =>
  withBusiness(db, scope, context =>
    assertModeChangeIn(context, productId, mode),
  );
