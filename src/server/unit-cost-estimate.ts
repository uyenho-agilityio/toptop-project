import 'server-only';

import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { LISTING_STATUS_LINKED } from '@/constants';
import type { BusinessScope } from '@/types';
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
  stockMovement,
  unitCostEstimate,
} from './database/tables';
import { assertAdmin } from './module-access';
import { stockIn } from './stock-movements';

// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5 and
// P-VAL-6). Created when a platform file is imported: for each item of a linked listing of the
// shop that is tracked by quantity, has stock on hand, has no receipt yet and no open estimate.
// A combo base item gets its listing price divided by N (the component quantity).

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

const hasOpenEstimate = async (context: BusinessContext, skuId: string) => {
  const [row] = await context.tx
    .select({ id: unitCostEstimate.id })
    .from(unitCostEstimate)
    .where(
      and(
        eq(unitCostEstimate.businessId, context.businessId),
        eq(unitCostEstimate.skuId, skuId),
        isNull(unitCostEstimate.supersededAt),
      ),
    )
    .limit(1);
  return row !== undefined;
};

export const createEstimatesOnImport = async (
  context: BusinessContext,
  shopId: string,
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
    if ((await stockIn(context, row.skuId)) <= 0) continue;
    if (await hasReceipt(context, row.skuId)) continue;
    if (await hasOpenEstimate(context, row.skuId)) continue;

    const divisor = row.quantity > 1 ? row.quantity : null;
    await tx.insert(unitCostEstimate).values({
      businessId,
      skuId: row.skuId,
      unitCost: estimateOf(listingPrice, divisor),
      source: estimateSourceOf(divisor),
      comboDivisor: divisor,
      listingPrice,
      createdBy: userId,
    });
  }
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

export type EditEstimateInput = z.input<typeof editInputSchema>;

// The Admin changes the estimate of an item (P-VAL-5). The change is written to the change
// log in the same transaction. A change to the same figure writes nothing.
export const editEstimate = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: EditEstimateInput,
): Promise<void> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const parsed = editInputSchema.parse(input);
    const { tx, businessId } = context;
    const [open] = await tx
      .select({ id: unitCostEstimate.id, unitCost: unitCostEstimate.unitCost })
      .from(unitCostEstimate)
      .where(
        and(
          eq(unitCostEstimate.businessId, businessId),
          eq(unitCostEstimate.skuId, parsed.skuId),
          isNull(unitCostEstimate.supersededAt),
        ),
      )
      .limit(1);
    if (!open)
      throw new UnitCostEstimateError(404, 'This item has no estimate');
    if (open.unitCost === parsed.unitCost) return;

    await tx
      .update(unitCostEstimate)
      .set({ unitCost: parsed.unitCost })
      .where(eq(unitCostEstimate.id, open.id));
    await recordChange(context, {
      action: 'unit_cost_estimate.edit',
      recordType: 'unit_cost_estimate',
      recordId: open.id,
      before: { unitCost: open.unitCost },
      after: { unitCost: parsed.unitCost },
    });
  });
