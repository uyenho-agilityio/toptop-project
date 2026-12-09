import 'server-only';

import { and, asc, eq, isNotNull, ne } from 'drizzle-orm';
import { confirmListingsInputSchema, listingComponentSchema } from '@/schemas';
import { z } from 'zod';
import type { BusinessScope } from '@/types';
import {
  LISTING_DRAFT_UNIT,
  LISTING_NAME_MAX_LENGTH,
  LISTING_STATUS_LINKED,
  LISTING_STATUS_PENDING,
} from '@/constants';
import { findAutoLinkItemId } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { assertAdmin } from './module-access';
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
    const [draft] = await tx
      .insert(sku)
      .values({
        businessId,
        productId: created.id,
        code,
        unit: LISTING_DRAFT_UNIT,
        status: 'draft',
      })
      .returning({ id: sku.id });
    const [pending] = await tx
      .insert(listing)
      .values({
        businessId,
        shopId,
        platformSkuId: line.platformSkuId,
        sellerSku: line.sellerSku,
        name: nameOf(line),
        variation: line.variation,
        status: LISTING_STATUS_PENDING,
      })
      .returning({ id: listing.id });
    // The draft item is the pending listing's one line, so confirming knows which item to keep or replace.
    await tx.insert(listingComponent).values({
      businessId,
      listingId: pending.id,
      skuId: draft.id,
      quantity: 1,
    });
  }
};

export class ListingError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Confirms pending platform products (Q-MAP-4, Q6). "Single item" keeps the draft item with
// the Admin's unit. "Combo" and "Link to an existing item" replace the draft item with the
// chosen item lines and remove the draft item, which has no history (Q-CAT-6). The new lines
// affect new orders only; the stock of waiting orders is deducted by T-73 (Q1).
export const confirmListings = (
  db: TenantDatabase,
  scope: BusinessScope,
  rawInput: unknown,
) =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const input = confirmListingsInputSchema.parse(rawInput);
    const { tx, businessId } = context;

    for (const listingId of input.listingIds) {
      const [pending] = await tx
        .select({ status: listing.status })
        .from(listing)
        .where(
          and(eq(listing.businessId, businessId), eq(listing.id, listingId)),
        );
      if (pending === undefined)
        throw new ListingError(404, 'Platform product not found');
      if (pending.status !== LISTING_STATUS_PENDING)
        throw new ListingError(409, 'Platform product is already linked');

      const draftLines = await tx
        .select({ id: listingComponent.id, skuId: listingComponent.skuId })
        .from(listingComponent)
        .where(eq(listingComponent.listingId, listingId));

      if (input.action === 'single') {
        const [draftLine] = draftLines;
        if (draftLine === undefined)
          throw new ListingError(409, 'Platform product has no draft item');
        await tx
          .update(sku)
          .set({ unit: input.unit, status: 'active' })
          .where(
            and(eq(sku.businessId, businessId), eq(sku.id, draftLine.skuId)),
          );
      } else {
        await tx
          .delete(listingComponent)
          .where(eq(listingComponent.listingId, listingId));
        for (const line of draftLines)
          await tx
            .delete(sku)
            .where(and(eq(sku.businessId, businessId), eq(sku.id, line.skuId)));
        await tx.insert(listingComponent).values(
          input.components.map(component => ({
            businessId,
            listingId,
            skuId: component.skuId,
            quantity: component.quantity,
          })),
        );
      }

      await tx
        .update(listing)
        .set({ status: LISTING_STATUS_LINKED })
        .where(
          and(eq(listing.businessId, businessId), eq(listing.id, listingId)),
        );
    }
  });

// Changes the items of a linked platform product (P-CAT-2). The new lines apply to new orders
// only: no order and no old figure is changed here, and the Admin recounts stock for old
// figures (P-CAT-2).
export const changeListingLink = (
  db: TenantDatabase,
  scope: BusinessScope,
  listingId: string,
  rawComponents: unknown,
) =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const components = z
      .array(listingComponentSchema)
      .min(1)
      .parse(rawComponents);
    const { tx, businessId } = context;

    const [row] = await tx
      .select({ status: listing.status })
      .from(listing)
      .where(
        and(eq(listing.businessId, businessId), eq(listing.id, listingId)),
      );
    if (row === undefined)
      throw new ListingError(404, 'Platform product not found');
    if (row.status !== LISTING_STATUS_LINKED)
      throw new ListingError(
        409,
        'Confirm the platform product before changing its link',
      );

    await tx
      .delete(listingComponent)
      .where(eq(listingComponent.listingId, listingId));
    await tx.insert(listingComponent).values(
      components.map(component => ({
        businessId,
        listingId,
        skuId: component.skuId,
        quantity: component.quantity,
      })),
    );
  });

export type PlatformListingRow = {
  id: string;
  platformSkuId: string;
  name: string;
  variation: string | null;
  status: string;
  items: { code: string; quantity: number }[];
};

// The platform products of one status with the items they use (Q7). A pending product shows
// its draft item until the Admin confirms it.
export const listPlatformListings = (
  db: TenantDatabase,
  scope: BusinessScope,
  status: 'pending' | 'linked',
): Promise<PlatformListingRow[]> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const rows = await tx
      .select({
        id: listing.id,
        platformSkuId: listing.platformSkuId,
        name: listing.name,
        variation: listing.variation,
        status: listing.status,
      })
      .from(listing)
      .where(
        and(eq(listing.businessId, businessId), eq(listing.status, status)),
      )
      .orderBy(asc(listing.platformSkuId));
    const lines = await tx
      .select({
        listingId: listingComponent.listingId,
        code: sku.code,
        quantity: listingComponent.quantity,
      })
      .from(listingComponent)
      .innerJoin(sku, eq(sku.id, listingComponent.skuId))
      .where(eq(listingComponent.businessId, businessId));

    return rows.map(row => ({
      id: row.id,
      platformSkuId: row.platformSkuId,
      name: row.name,
      variation: row.variation,
      status: row.status,
      items: lines
        .filter(line => line.listingId === row.id)
        .map(line => ({ code: line.code, quantity: line.quantity })),
    }));
  });
