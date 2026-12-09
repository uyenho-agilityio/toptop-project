import 'server-only';

import {
  LISTING_DRAFT_UNIT,
  LISTING_STATUS_PENDING,
} from '@/constants';
import type { BusinessContext } from './database';
import { listing, product, sku } from './database/tables';
import { freeGeneratedCode } from './inventory-items';

// Platform products from imported orders (T-65, spec m3-catalog, Q-MAP-3, Q-MAP-4,
// P-CAT-1). The caller runs inside the Business scope (withBusiness).

export type PlatformLine = {
  platformSkuId: string;
  sellerSku: string | null;
  name: string;
  variation: string | null;
};

// A platform product that matches no item becomes a pending listing with a draft item
// (Q-MAP-4), so the Admin confirms it on the confirmation screen.
export const recordPlatformListings = async (
  context: BusinessContext,
  shopId: string,
  lines: PlatformLine[],
) => {
  const { tx, businessId } = context;
  for (const line of lines) {
    const code = await freeGeneratedCode(context);
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: line.name })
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
      name: line.name,
      variation: line.variation,
      status: LISTING_STATUS_PENDING,
    });
  }
};
