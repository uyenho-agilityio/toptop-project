import 'server-only';

import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { LISTING_STATUS_LINKED } from '@/constants';
import type { BusinessScope, UnitCostEstimateView } from '@/types';
import { estimateOf, estimateSourceOf, parseVnd } from '@/utils';
import { recordChange } from './change-log';
import {
  type BusinessContext,
  type TenantDatabase,
  withBusiness,
} from './database/scope';
import {
  listing,
  listingComponent,
  product,
  sku,
  stockLocation,
  stockMovement,
  unitCostEstimate,
} from './database/tables';
import { assertAdmin } from './module-access';

// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-3,
// P-VAL-5, P-VAL-6). Model (decision B): the estimate values the units with no cost (unpriced)
// on import, so stock value includes it. Units valued at the estimate are the units on hand
// that are not unpriced: `onHand - unpriced_quantity`. A change of the estimate, or the first
// receipt, moves that value by a revaluation line (quantity 0).

const onHandOf = async (context: BusinessContext, skuId: string) => {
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

const unpricedOf = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({ unpriced: sku.unpricedQuantity })
    .from(sku)
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));
  return row?.unpriced ?? 0;
};

const openEstimateOf = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({
      id: unitCostEstimate.id,
      unitCost: unitCostEstimate.unitCost,
    })
    .from(unitCostEstimate)
    .where(
      and(
        eq(unitCostEstimate.businessId, context.businessId),
        eq(unitCostEstimate.skuId, skuId),
        isNull(unitCostEstimate.supersededAt),
      ),
    )
    .limit(1);
  return row;
};

const hasReceipt = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({ id: stockMovement.id })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        eq(stockMovement.skuId, skuId),
        eq(stockMovement.movementType, 'receipt'),
      ),
    )
    .limit(1);
  return row !== undefined;
};

// The units valued at the estimate: on hand, less the units with no cost.
const valuedAtEstimateOf = async (context: BusinessContext, skuId: string) =>
  Math.max(
    0,
    (await onHandOf(context, skuId)) - (await unpricedOf(context, skuId)),
  );

// Writes a revaluation line of the given value (quantity 0) and moves the stock value.
const postRevaluation = async (
  context: BusinessContext,
  skuId: string,
  value: number,
  effectiveDate: string,
) => {
  if (value === 0) return;
  const [location] = await context.tx
    .select({ id: stockLocation.id })
    .from(stockLocation)
    .where(
      and(
        eq(stockLocation.businessId, context.businessId),
        eq(stockLocation.isDefault, true),
      ),
    );
  await context.tx.insert(stockMovement).values({
    businessId: context.businessId,
    skuId,
    locationId: location.id,
    movementType: 'revaluation',
    quantity: 0,
    effectiveDate,
    value,
    createdBy: context.userId,
  });
  await context.tx
    .update(sku)
    .set({ stockValue: sql`${sku.stockValue} + ${value}` })
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));
};

const today = () => new Date().toISOString().slice(0, 10);

// Creates the estimate of each item of a linked listing of the shop that is tracked by
// quantity, has no receipt yet, no open estimate, and units with no cost (Q8, P-VAL-5). The
// unpriced units are valued at the estimate on the spot.
export const createEstimatesOnImport = async (
  context: BusinessContext,
  shopId: string,
  effectiveDate: string = today(),
): Promise<void> => {
  const { tx, businessId, userId } = context;
  const rows = await tx
    .select({
      price: sql<string | null>`${listing.raw}->>'price'`,
      skuId: listingComponent.skuId,
      quantity: listingComponent.quantity,
      trackingMode: product.trackingMode,
    })
    .from(listing)
    .innerJoin(
      listingComponent,
      and(
        eq(listingComponent.businessId, listing.businessId),
        eq(listingComponent.listingId, listing.id),
      ),
    )
    .innerJoin(
      sku,
      and(eq(sku.businessId, businessId), eq(sku.id, listingComponent.skuId)),
    )
    .innerJoin(
      product,
      and(eq(product.businessId, businessId), eq(product.id, sku.productId)),
    )
    .where(
      and(
        eq(listing.businessId, businessId),
        eq(listing.shopId, shopId),
        eq(listing.status, LISTING_STATUS_LINKED),
      ),
    );

  for (const row of rows) {
    if (row.trackingMode !== 'quantity') continue;
    const listingPrice = parseVnd(row.price ?? '');
    if (listingPrice === null) continue;
    const units = await unpricedOf(context, row.skuId);
    if (units <= 0) continue;
    if (await hasReceipt(context, row.skuId)) continue;
    if (await openEstimateOf(context, row.skuId)) continue;

    const divisor = row.quantity > 1 ? row.quantity : null;
    const unitCost = estimateOf(listingPrice, divisor);
    await tx.insert(unitCostEstimate).values({
      businessId,
      skuId: row.skuId,
      unitCost,
      source: estimateSourceOf(divisor),
      comboDivisor: divisor,
      listingPrice,
      createdBy: userId,
    });
    await postRevaluation(context, row.skuId, units * unitCost, effectiveDate);
    await tx
      .update(sku)
      .set({ unpricedQuantity: 0 })
      .where(and(eq(sku.businessId, businessId), eq(sku.id, row.skuId)));
  }
};

// The first receipt of an item with an open estimate: the units valued at the estimate move to
// the receipt cost, and the estimate is superseded and kept. Call before the receipt is written.
export const revalueOnReceipt = async (
  context: BusinessContext,
  input: { skuId: string; unitCost: number; effectiveDate: string },
): Promise<void> => {
  const open = await openEstimateOf(context, input.skuId);
  if (!open) return;
  const valued = await valuedAtEstimateOf(context, input.skuId);
  await postRevaluation(
    context,
    input.skuId,
    valued * (input.unitCost - open.unitCost),
    input.effectiveDate,
  );
  await context.tx
    .update(unitCostEstimate)
    .set({ supersededAt: sql`now()` })
    .where(
      and(
        eq(unitCostEstimate.businessId, context.businessId),
        eq(unitCostEstimate.id, open.id),
      ),
    );
};

export class UnitCostEstimateError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'UnitCostEstimateError';
  }
}

const editInputSchema = z.object({
  skuId: z.uuid(),
  unitCost: z.number().int().min(0),
});

// The input comes from the request, so it is untrusted until the schema has parsed it.
export type EditEstimateInput = { skuId: string; unitCost: unknown };

// The Admin changes the estimate of an item (P-VAL-5). The change is written to the change
// log, and the units valued at the estimate are revalued, in the same transaction.
export const editEstimate = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: EditEstimateInput,
): Promise<void> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const parsed = editInputSchema.parse(input);
    const open = await openEstimateOf(context, parsed.skuId);
    if (!open)
      throw new UnitCostEstimateError(404, 'This item has no estimate');
    if (open.unitCost === parsed.unitCost) return;

    const valued = await valuedAtEstimateOf(context, parsed.skuId);
    await context.tx
      .update(unitCostEstimate)
      .set({ unitCost: parsed.unitCost })
      .where(
        and(
          eq(unitCostEstimate.businessId, context.businessId),
          eq(unitCostEstimate.id, open.id),
        ),
      );
    await postRevaluation(
      context,
      parsed.skuId,
      valued * (parsed.unitCost - open.unitCost),
      today(),
    );
    await recordChange(context, {
      action: 'unit_cost_estimate.edit',
      recordType: 'unit_cost_estimate',
      recordId: open.id,
      before: { unitCost: open.unitCost },
      after: { unitCost: parsed.unitCost },
    });
  });

const createInputSchema = z.object({
  skuId: z.uuid(),
  unitCost: z.number().int().min(0),
});

// The Admin enters the first estimate of an item tracked by quantity that has no receipt yet, by
// hand (P-VAL-5). The units on hand with no cost are valued at it, in the same transaction.
export const createEstimate = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: EditEstimateInput,
): Promise<void> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const parsed = createInputSchema.parse(input);
    if (await openEstimateOf(context, parsed.skuId))
      throw new UnitCostEstimateError(409, 'This item already has an estimate');
    if (await hasReceipt(context, parsed.skuId))
      throw new UnitCostEstimateError(409, 'This item already has a receipt');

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
      .where(
        and(eq(sku.businessId, context.businessId), eq(sku.id, parsed.skuId)),
      );
    if (!row) throw new UnitCostEstimateError(404, 'Item not found');
    if (row.trackingMode !== 'quantity')
      throw new UnitCostEstimateError(
        400,
        'Only an item tracked by quantity can carry an estimate',
      );

    const units = await unpricedOf(context, parsed.skuId);
    const [created] = await context.tx
      .insert(unitCostEstimate)
      .values({
        businessId: context.businessId,
        skuId: parsed.skuId,
        unitCost: parsed.unitCost,
        source: 'manual',
        comboDivisor: null,
        listingPrice: null,
        createdBy: context.userId,
      })
      .returning({ id: unitCostEstimate.id });
    await postRevaluation(
      context,
      parsed.skuId,
      units * parsed.unitCost,
      today(),
    );
    if (units > 0)
      await context.tx
        .update(sku)
        .set({ unpricedQuantity: 0 })
        .where(
          and(eq(sku.businessId, context.businessId), eq(sku.id, parsed.skuId)),
        );
    await recordChange(context, {
      action: 'unit_cost_estimate.create',
      recordType: 'unit_cost_estimate',
      recordId: created.id,
      before: null,
      after: { unitCost: parsed.unitCost, source: 'manual' },
    });
  });

// The open estimate of an item, for the Admin to see on the item (P-VAL-5), or null. The cost
// is money data, so a User is refused here as well as at the route.
export const getEstimateOf = async (
  context: BusinessContext,
  skuId: string,
): Promise<UnitCostEstimateView | null> => {
  await assertAdmin(context);
  const [row] = await context.tx
    .select({
      unitCost: unitCostEstimate.unitCost,
      source: unitCostEstimate.source,
      comboDivisor: unitCostEstimate.comboDivisor,
      listingPrice: unitCostEstimate.listingPrice,
    })
    .from(unitCostEstimate)
    .where(
      and(
        eq(unitCostEstimate.businessId, context.businessId),
        eq(unitCostEstimate.skuId, skuId),
        isNull(unitCostEstimate.supersededAt),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    unitCost: row.unitCost,
    source: row.source as UnitCostEstimateView['source'],
    comboDivisor: row.comboDivisor,
    listingPrice: row.listingPrice,
  };
};
