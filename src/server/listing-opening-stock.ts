import 'server-only';

import { and, eq } from 'drizzle-orm';
import { warehouseTotalOf } from '@/utils';
import type { BusinessContext } from './database';
import { listing, listingComponent, product, sku } from './database/tables';
import { dayInZone } from './reorder-point';
import { ledgerOf } from './inventory-items';
import { postManualMovementIn } from './stock-movements';

// The platform's stock becomes the opening count of the items it links to (Q-MAP-5). It runs
// when the Admin confirms a link: each item of the link that has never been counted gets one
// count line, the platform's warehouse total times the line's quantity, in the item's own units.
// Only the first confirmed link sets an item's figure, so the stock of several platforms is never
// added together. Lot and serial products are not counted here: they need their lot or serials.
export const openStockFromListing = async (
  context: BusinessContext,
  listingId: string,
) => {
  const { tx, businessId } = context;
  const [row] = await tx
    .select({ raw: listing.raw })
    .from(listing)
    .where(and(eq(listing.businessId, businessId), eq(listing.id, listingId)));
  const total = warehouseTotalOf(
    (row?.raw ?? null) as Record<string, string> | null,
  );
  if (total === null || total <= 0) return;

  const lines = await tx
    .select({
      skuId: listingComponent.skuId,
      quantity: listingComponent.quantity,
      trackingMode: product.trackingMode,
    })
    .from(listingComponent)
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
        eq(listingComponent.businessId, businessId),
        eq(listingComponent.listingId, listingId),
      ),
    );
  if (lines.length === 0) return;

  const ledgers = await ledgerOf(
    context,
    lines.map(line => line.skuId),
  );
  for (const line of lines) {
    if (line.trackingMode !== 'quantity') continue;
    if (ledgers.get(line.skuId)?.counted) continue;
    await postManualMovementIn(context, {
      skuId: line.skuId,
      movementType: 'count',
      quantity: total * line.quantity,
      effectiveDate: dayInZone(new Date()),
    });
  }
};
