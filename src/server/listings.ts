import 'server-only';

import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { confirmListingsInputSchema, listingComponentSchema } from '@/schemas';
import { z } from 'zod';
import type { BusinessScope, PageRequest, PlatformListingPage } from '@/types';
import {
  LISTING_DRAFT_UNIT,
  LISTING_NAME_MAX_LENGTH,
  LISTING_STATUS_LINKED,
  LISTING_STATUS_PENDING,
} from '@/constants';
import {
  comboStockOf,
  findAutoLinkItemId,
  hasComboWords,
  isComboLines,
  pagingFor,
  suggestComboOf,
  warehouseTotalOf,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { assertAdmin, canOpenModule } from './module-access';
import { listing, listingComponent, product, sku } from './database/tables';
import { applyPendingForListing } from './order-stock';
import { freeGeneratedCode, shownStockOf } from './inventory-items';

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
// A new platform product with no item yet is a pending listing with no item (Q-MAP-4).
// The shop creates the items later with the create action, not during import.
const addPendingListing = async (
  context: BusinessContext,
  shopId: string,
  line: PlatformLine,
) => {
  const { tx, businessId } = context;
  await tx.insert(listing).values({
    businessId,
    shopId,
    platformSkuId: line.platformSkuId,
    sellerSku: line.sellerSku,
    name: nameOf(line),
    variation: line.variation,
    status: LISTING_STATUS_PENDING,
  });
};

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
  ).map(row => row.sellerSku?.trim() ?? '');
  const listingCodes = [...savedCodes, ...fresh.map(codeOf)];

  const items = await tx
    .select({ id: sku.id, code: sku.code, status: sku.status })
    .from(sku)
    .where(and(eq(sku.businessId, businessId), ne(sku.status, 'inactive')));

  for (const line of fresh) {
    // A combo whose base item exists and is the only active item with its code is linked to it
    // times N, with no new item (Q-MAP-7). Checked before the P-CAT-1 match.
    // P-CAT-1 still applies: the seller SKU must appear on this one platform product only.
    const combo = suggestComboOf(line.name, line.sellerSku);
    const comboBase =
      combo === null
        ? []
        : items.filter(
            item => item.status === 'active' && item.code === combo.baseCode,
          );
    const sellerCodeCount = listingCodes.filter(
      code => code === codeOf(line),
    ).length;
    if (combo !== null && comboBase.length === 1 && sellerCodeCount === 1) {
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
        skuId: comboBase[0].id,
        quantity: combo.quantity,
      });
      continue;
    }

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

    await addPendingListing(context, shopId, line);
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
// the Admin's unit, or creates the item when the product has none (a combo or a backfilled
// product). "Combo" and "Link to an existing item" replace any draft item with the chosen
// item lines and remove that draft item, which has no history (Q-CAT-6). The new lines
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

    // Bulk confirmation handles single items only: a combo is confirmed one by one (T-155,
    // P-CAT-3). A combo may have no lines yet (Q-MAP-4), so the name and SKU suffix count too.
    // Checked before any row changes.
    if (input.action === 'single' && input.listingIds.length > 1) {
      const rows = await tx
        .select({
          id: listing.id,
          name: listing.name,
          sellerSku: listing.sellerSku,
        })
        .from(listing)
        .where(
          and(
            eq(listing.businessId, businessId),
            inArray(listing.id, input.listingIds),
          ),
        );
      const lines = await tx
        .select({
          listingId: listingComponent.listingId,
          quantity: listingComponent.quantity,
        })
        .from(listingComponent)
        .where(
          and(
            eq(listingComponent.businessId, businessId),
            inArray(listingComponent.listingId, input.listingIds),
          ),
        );
      for (const listingId of input.listingIds) {
        const row = rows.find(item => item.id === listingId);
        const listingLines = lines.filter(line => line.listingId === listingId);
        const isCombo =
          isComboLines(listingLines) ||
          (row !== undefined &&
            suggestComboOf(row.name, row.sellerSku) !== null);
        if (isCombo)
          throw new ListingError(409, 'A combo is confirmed one by one');
      }
    }

    for (const listingId of input.listingIds) {
      const [pending] = await tx
        .select({
          status: listing.status,
          name: listing.name,
          shopId: listing.shopId,
          platformSkuId: listing.platformSkuId,
        })
        .from(listing)
        .where(
          and(eq(listing.businessId, businessId), eq(listing.id, listingId)),
        );
      if (pending === undefined)
        throw new ListingError(404, 'Platform product not found');
      if (pending.status !== LISTING_STATUS_PENDING)
        throw new ListingError(409, 'Platform product is already linked');

      const draftLines = await tx
        .select({
          id: listingComponent.id,
          skuId: listingComponent.skuId,
          productId: sku.productId,
        })
        .from(listingComponent)
        .innerJoin(
          sku,
          and(
            eq(sku.businessId, listingComponent.businessId),
            eq(sku.id, listingComponent.skuId),
          ),
        )
        .where(
          and(
            eq(listingComponent.businessId, businessId),
            eq(listingComponent.listingId, listingId),
          ),
        );

      if (input.action === 'single') {
        const unit = input.unit;
        if (unit === undefined)
          throw new ListingError(400, 'A single item needs a unit of measure');
        const [draftLine] = draftLines;
        if (draftLine === undefined) {
          // A pending product with no draft item (from the pre-M3 backfill, or a suggested combo
          // the Admin confirms as a single item) gets its item now, with the Admin's unit (T-65, Q3).
          const code = await freeGeneratedCode(context);
          const [created] = await tx
            .insert(product)
            .values({ businessId, name: pending.name })
            .returning({ id: product.id });
          const [item] = await tx
            .insert(sku)
            .values({
              businessId,
              productId: created.id,
              code,
              unit,
              status: 'active',
            })
            .returning({ id: sku.id });
          await tx.insert(listingComponent).values({
            businessId,
            listingId,
            skuId: item.id,
            quantity: 1,
          });
        } else {
          await tx
            .update(sku)
            .set({ unit, status: 'active' })
            .where(
              and(eq(sku.businessId, businessId), eq(sku.id, draftLine.skuId)),
            );
        }
      } else {
        await tx
          .delete(listingComponent)
          .where(
            and(
              eq(listingComponent.businessId, businessId),
              eq(listingComponent.listingId, listingId),
            ),
          );
        for (const line of draftLines) {
          await tx
            .delete(sku)
            .where(and(eq(sku.businessId, businessId), eq(sku.id, line.skuId)));
          // The draft product has no other item once its draft item is gone (T-65, D2).
          await tx
            .delete(product)
            .where(
              and(
                eq(product.businessId, businessId),
                eq(product.id, line.productId),
              ),
            );
        }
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
      // The orders already imported for this product deduct now (T-73, Q-STK-3).
      await applyPendingForListing(
        context,
        pending.shopId,
        pending.platformSkuId,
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
      .where(
        and(
          eq(listingComponent.businessId, businessId),
          eq(listingComponent.listingId, listingId),
        ),
      );
    await tx.insert(listingComponent).values(
      components.map(component => ({
        businessId,
        listingId,
        skuId: component.skuId,
        quantity: component.quantity,
      })),
    );
  });

// The active items a platform product can be linked or changed to (T-156). Every one of them,
// not a page of the inventory, so a suggested base item is always offered in the confirm dialog.
export const listActiveItemOptions = (
  db: TenantDatabase,
  scope: BusinessScope,
) =>
  withBusiness(db, scope, async context => {
    const { tx, businessId } = context;
    if (!(await canOpenModule(context, 'inventory')))
      throw new ListingError(403, 'No access to the inventory');
    const rows = await tx
      .select({ id: sku.id, code: sku.code, name: product.name })
      .from(sku)
      .innerJoin(product, eq(product.id, sku.productId))
      .where(and(eq(sku.businessId, businessId), eq(sku.status, 'active')))
      .orderBy(asc(sku.code));
    return rows;
  });

// The platform products of one status with the items they use (Q7). A pending product shows
// its draft item until the Admin confirms it.
export const listPlatformListings = (
  db: TenantDatabase,
  scope: BusinessScope,
  status: 'pending' | 'linked',
  request: PageRequest,
): Promise<PlatformListingPage> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId } = context;
    if (!(await canOpenModule(context, 'inventory')))
      throw new ListingError(403, 'No access to the inventory');

    const [{ total }] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(listing)
      .where(
        and(eq(listing.businessId, businessId), eq(listing.status, status)),
      );
    const paging = pagingFor(total, request.page, request.pageSize);

    const rows = await tx
      .select({
        id: listing.id,
        platformSkuId: listing.platformSkuId,
        name: listing.name,
        variation: listing.variation,
        status: listing.status,
        sellerSku: listing.sellerSku,
        raw: listing.raw,
      })
      .from(listing)
      .where(
        and(eq(listing.businessId, businessId), eq(listing.status, status)),
      )
      .orderBy(asc(listing.platformSkuId), asc(listing.id))
      .limit(paging.pageSize)
      .offset((paging.page - 1) * paging.pageSize);
    // The lines of the listings on this page only.
    const pageIds = rows.map(row => row.id);
    const lines =
      pageIds.length === 0
        ? []
        : await tx
            .select({
              listingId: listingComponent.listingId,
              skuId: listingComponent.skuId,
              code: sku.code,
              quantity: listingComponent.quantity,
            })
            .from(listingComponent)
            .innerJoin(
              sku,
              and(
                eq(sku.businessId, listingComponent.businessId),
                eq(sku.id, listingComponent.skuId),
              ),
            )
            .where(
              and(
                eq(listingComponent.businessId, businessId),
                inArray(listingComponent.listingId, pageIds),
              ),
            );

    const stock = await shownStockOf(context, [
      ...new Set(lines.map(line => line.skuId)),
    ]);
    // A pending product's combo suggestion: the name and the SKU suffix agree, and the base
    // item exists and is active (Q-MAP-6, P-CAT-1). Derived here, never stored.
    const suggestions = rows.flatMap(row => {
      if (row.status !== 'pending') return [];
      const suggestion = suggestComboOf(row.name, row.sellerSku);
      return suggestion ? [{ rowId: row.id, ...suggestion }] : [];
    });
    const activeCodes = new Set(
      suggestions.length === 0
        ? []
        : (
            await tx
              .select({ code: sku.code })
              .from(sku)
              .where(
                and(
                  eq(sku.businessId, businessId),
                  eq(sku.status, 'active'),
                  inArray(
                    sku.code,
                    suggestions.map(item => item.baseCode),
                  ),
                ),
              )
          ).map(match => match.code),
    );
    const listed = rows.map(row => {
      const own = lines.filter(line => line.listingId === row.id);
      const suggestion = suggestions.find(item => item.rowId === row.id);
      return {
        id: row.id,
        platformSkuId: row.platformSkuId,
        name: row.name,
        variation: row.variation,
        status: row.status,
        items: own.map(line => ({ code: line.code, quantity: line.quantity })),
        referenceStock: warehouseTotalOf(
          (row.raw ?? null) as Record<string, string> | null,
        ),
        appStock: comboStockOf(
          own.map(line => ({
            quantity: line.quantity,
            stock: stock.get(line.skuId) ?? null,
          })),
        ),
        suggestedCombo:
          suggestion && activeCodes.has(suggestion.baseCode)
            ? { code: suggestion.baseCode, quantity: suggestion.quantity }
            : null,
      };
    });
    return { rows: listed, paging };
  });

// The create action (Q-MAP-4, Q-MAP-7): the shop owner runs it once, after import. It plans
// the pending platform products that have no item yet: a single product gets a draft item,
// a combo whose base item exists is linked to it times N, and a combo with no base item stays
// pending. Linked and confirmed products are never changed, so a second run adds nothing.
type CreateCandidate = {
  id: string;
  shopId: string;
  platformSkuId: string;
  sellerSku: string | null;
  name: string;
  variation: string | null;
};

const planCreateItems = async (context: BusinessContext) => {
  await assertAdmin(context);
  const { tx, businessId } = context;

  const pending = await tx
    .select({
      id: listing.id,
      shopId: listing.shopId,
      platformSkuId: listing.platformSkuId,
      sellerSku: listing.sellerSku,
      name: listing.name,
      variation: listing.variation,
    })
    .from(listing)
    .where(
      and(
        eq(listing.businessId, businessId),
        eq(listing.status, LISTING_STATUS_PENDING),
      ),
    );
  const linkedCount = (
    await tx
      .select({ id: listing.id })
      .from(listing)
      .where(
        and(
          eq(listing.businessId, businessId),
          eq(listing.status, LISTING_STATUS_LINKED),
        ),
      )
  ).length;

  const pendingIds = pending.map(row => row.id);
  const withLines = new Set(
    pendingIds.length === 0
      ? []
      : (
          await tx
            .select({ listingId: listingComponent.listingId })
            .from(listingComponent)
            .where(
              and(
                eq(listingComponent.businessId, businessId),
                inArray(listingComponent.listingId, pendingIds),
              ),
            )
        ).map(row => row.listingId),
  );
  const candidates: CreateCandidate[] = pending.filter(
    row => !withLines.has(row.id),
  );

  const items = await tx
    .select({ id: sku.id, code: sku.code, status: sku.status })
    .from(sku)
    .where(and(eq(sku.businessId, businessId), ne(sku.status, 'inactive')));
  const allCodes = (
    await tx
      .select({ sellerSku: listing.sellerSku })
      .from(listing)
      .where(eq(listing.businessId, businessId))
  ).map(row => row.sellerSku?.trim() ?? '');

  const toDraft: CreateCandidate[] = [];
  let comboKept = 0;
  const toLink: { row: CreateCandidate; skuId: string; quantity: number }[] =
    [];
  let waitForBase = 0;
  for (const row of candidates) {
    const combo = suggestComboOf(row.name, row.sellerSku);
    if (combo === null) {
      // A product with a pack word in its name or variation is a combo: it has no item of its
      // own, so it stays pending for the Admin (Q-MAP-6, Q-MAP-4).
      const isCombo =
        hasComboWords(row.name) || hasComboWords(row.variation ?? '');
      if (isCombo) comboKept++;
      else toDraft.push(row);
      continue;
    }
    const base = items.filter(
      item => item.status === 'active' && item.code === combo.baseCode,
    );
    const code = row.sellerSku?.trim() ?? '';
    const codeCount = allCodes.filter(other => other === code).length;
    if (base.length === 1 && codeCount === 1)
      toLink.push({ row, skuId: base[0].id, quantity: combo.quantity });
    else waitForBase++;
  }

  return {
    pending: pending.length,
    linked: linkedCount,
    toDraft,
    toLink,
    waitForBase,
    comboKept,
  };
};

// The counts the Admin sees before the create action runs (Q-MAP-4).
export const previewCreateItems = async (context: BusinessContext) => {
  const plan = await planCreateItems(context);
  return {
    pending: plan.pending,
    toDraft: plan.toDraft.length,
    toLink: plan.toLink.length,
    waitForBase: plan.waitForBase,
    comboKept: plan.comboKept,
    linked: plan.linked,
  };
};

// Runs the create action: adds draft items and combo links, changes nothing else.
export const createItemsFromListings = async (context: BusinessContext) => {
  const plan = await planCreateItems(context);
  const { tx, businessId } = context;

  for (const item of plan.toLink) {
    await tx.insert(listingComponent).values({
      businessId,
      listingId: item.row.id,
      skuId: item.skuId,
      quantity: item.quantity,
    });
    await tx
      .update(listing)
      .set({ status: LISTING_STATUS_LINKED })
      .where(
        and(eq(listing.businessId, businessId), eq(listing.id, item.row.id)),
      );
    await applyPendingForListing(
      context,
      item.row.shopId,
      item.row.platformSkuId,
    );
  }

  for (const row of plan.toDraft) {
    const code = await freeGeneratedCode(context);
    const [created] = await tx
      .insert(product)
      .values({
        businessId,
        name: row.name.slice(0, LISTING_NAME_MAX_LENGTH),
      })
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
    await tx.insert(listingComponent).values({
      businessId,
      listingId: row.id,
      skuId: draft.id,
      quantity: 1,
    });
  }

  return { created: plan.toDraft.length, linked: plan.toLink.length };
};

// Hand-entered order lines (T-65, O1): the code the Admin typed is the platform SKU ID. A code
// that matches exactly one active item links to that item with the line quantity; any other
// code stays pending under the typed code. A code already recorded for the shop is kept.
export const recordTypedLines = async (
  context: BusinessContext,
  shopId: string,
  lines: { code: string; name: string; quantity: number }[],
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
  const items = await tx
    .select({ id: sku.id, code: sku.code })
    .from(sku)
    .where(and(eq(sku.businessId, businessId), ne(sku.status, 'inactive')));

  const totals = new Map<string, { name: string; quantity: number }>();
  for (const line of lines) {
    const code = line.code.trim();
    if (code === '' || known.has(code)) continue;
    const total = totals.get(code);
    totals.set(code, {
      name: total?.name ?? line.name,
      quantity: (total?.quantity ?? 0) + line.quantity,
    });
  }

  for (const [code, total] of totals) {
    const platform: PlatformLine = {
      platformSkuId: code,
      sellerSku: code,
      name: total.name,
      variation: null,
    };
    const matches = items.filter(item => item.code === code);
    if (matches.length === 1) {
      const [linked] = await tx
        .insert(listing)
        .values({
          businessId,
          shopId,
          platformSkuId: code,
          sellerSku: code,
          name: nameOf(platform),
          variation: null,
          status: LISTING_STATUS_LINKED,
        })
        .returning({ id: listing.id });
      await tx.insert(listingComponent).values({
        businessId,
        listingId: linked.id,
        skuId: matches[0].id,
        quantity: total.quantity,
      });
      continue;
    }
    await addPendingListing(context, shopId, platform);
  }
};

// The create action for the database scope (Q-MAP-4): the preview and the run, Admin only.
export const previewCreateItemsFor = (
  db: TenantDatabase,
  scope: BusinessScope,
) => withBusiness(db, scope, context => previewCreateItems(context));

export const createItemsFor = (db: TenantDatabase, scope: BusinessScope) =>
  withBusiness(db, scope, context => createItemsFromListings(context));
