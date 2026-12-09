import 'server-only';

import { and, eq, isNotNull, ne } from 'drizzle-orm';
import {
  LISTING_DRAFT_UNIT,
  LISTING_NAME_MAX_LENGTH,
  LISTING_STATUS_LINKED,
  LISTING_STATUS_PENDING,
} from '@/constants';
import { findAutoLinkItemId } from '@/utils';
import type { BusinessContext } from './database';
import { listing, listingComponent, product, sku } from './database/tables';
import { freeGeneratedCode } from './inventory-items';

// Platform products from imported orders (T-65, spec m3-catalog, Q-MAP-3, Q-MAP-4,
// P-CAT-1). The caller runs inside the Business scope (withBusiness).

export type PlatformLine = {
  platformSkuId: string;
  sellerSku: string | null;
  name: string;
  variation: string | null;
};

const codeOf = (line: PlatformLine) => line.sellerSku?.trim() ?? '';

const nameOf = (line: PlatformLine) =>
  line.name.slice(0, LISTING_NAME_MAX_LENGTH);

// Records the platform products of one file or entry. A product already recorded for the
// shop is kept as it is: a second import creates no item and no second listing. A new
// product is linked to its item when P-CAT-1 allows it, counting the seller codes of the
// whole batch, so two new products that share a code are both left pending.
export const recordPlatformListings = async (
  context: BusinessContext,
  shopId: string,
  lines: PlatformLine[],
) => {
  const { tx, businessId } = context;

  const known = new Set(
    (
      await tx
        .select({ platformSkuId: listing.platformSkuId })
        .from(listing)
        .where(
          and(eq(listing.businessId, businessId), eq(listing.shopId, shopId)),
        )
    ).map(row => row.platformSkuId),
  );
  const fresh = lines.filter(
    (line, index) =>
      !known.has(line.platformSkuId) &&
      lines.findIndex(other => other.platformSkuId === line.platformSkuId) ===
        index,
  );
  if (fresh.length === 0) return;

  const savedCodes = (
    await tx
      .select({ sellerSku: listing.sellerSku })
      .from(listing)
      .where(
        and(eq(listing.businessId, businessId), isNotNull(listing.sellerSku)),
      )
  ).map(row => row.sellerSku ?? '');
  const listingCodes = [...savedCodes, ...fresh.map(codeOf)];

  const items = await tx
    .select({ id: sku.id, code: sku.code })
    .from(sku)
    .where(and(eq(sku.businessId, businessId), ne(sku.status, 'inactive')));

  for (const line of fresh) {
    const sellerCode = codeOf(line);
    const matchedId =
      sellerCode === ''
        ? null
        : findAutoLinkItemId(sellerCode, items, listingCodes);

    if (matchedId !== null) {
      const [linked] = await tx
        .insert(listing)
        .values({
          businessId,
          shopId,
          platformSkuId: line.platformSkuId,
          sellerSku: line.sellerSku,
          name: nameOf(line),
          variation: line.variation,
          status: LISTING_STATUS_LINKED,
        })
        .returning({ id: listing.id });
      await tx.insert(listingComponent).values({
        businessId,
        listingId: linked.id,
        skuId: matchedId,
        quantity: 1,
      });
      continue;
    }

    const code = await freeGeneratedCode(context);
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: nameOf(line) })
      .returning({ id: product.id });
    await tx.insert(sku).values({
      businessId,
      productId: created.id,
      code,
      unit: LISTING_DRAFT_UNIT,
      status: 'draft',
    });
    await tx.insert(listing).values({
      businessId,
      shopId,
      platformSkuId: line.platformSkuId,
      sellerSku: line.sellerSku,
      name: nameOf(line),
      variation: line.variation,
      status: LISTING_STATUS_PENDING,
    });
  }
};
