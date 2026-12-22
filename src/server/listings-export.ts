import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import type { BusinessScope } from '@/types';
import type { TemplateRow } from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  listing,
  listingComponent,
  product,
  productCategory,
  sku,
} from './database/tables';
import { assertAdmin } from './module-access';

// Which export: the items, or the platform products with their links.
export const EXPORT_KINDS = ['items', 'platform'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

// The export of the current items and platform products (spec m3-catalog, Q-TPL-3). Each
// row is in the layout of its template, so the file can be read back to restore them. Only
// the Admin exports, and only the caller's Business is read.

// The items of the Business, one row each, in the products-and-items template layout.
export const exportItemRows = async (
  context: BusinessContext,
): Promise<TemplateRow[]> => {
  await assertAdmin(context);
  const { tx, businessId } = context;
  const rows = await tx
    .select({
      name: product.name,
      unit: sku.unit,
      categoryName: productCategory.name,
      code: sku.code,
      salePrice: sku.salePrice,
      status: sku.status,
    })
    .from(sku)
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .leftJoin(
      productCategory,
      and(
        eq(productCategory.businessId, product.businessId),
        eq(productCategory.id, product.categoryId),
      ),
    )
    .where(eq(sku.businessId, businessId))
    .orderBy(asc(sku.code));

  return rows.map(row => ({
    name: row.name,
    unit: row.unit,
    category: row.categoryName ?? '',
    code: row.code,
    sellingPrice: row.salePrice === null ? '' : String(row.salePrice),
    status: row.status,
  }));
};

// The platform products of the Business with their item links: one row per link, or one row
// with an empty item when the product has none yet.
export const exportPlatformRows = async (
  context: BusinessContext,
): Promise<TemplateRow[]> => {
  await assertAdmin(context);
  const { tx, businessId } = context;
  const listings = await tx
    .select({
      id: listing.id,
      platformSkuId: listing.platformSkuId,
      sellerSku: listing.sellerSku,
      name: listing.name,
      variation: listing.variation,
      status: listing.status,
    })
    .from(listing)
    .where(eq(listing.businessId, businessId))
    .orderBy(asc(listing.platformSkuId));
  const links = await tx
    .select({
      listingId: listingComponent.listingId,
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
    .where(eq(listingComponent.businessId, businessId))
    .orderBy(asc(sku.code));

  return listings.flatMap(row => {
    const base = {
      platformSkuId: row.platformSkuId,
      sellerSku: row.sellerSku ?? '',
      name: row.name,
      variation: row.variation ?? '',
      listingStatus: row.status,
    };
    const own = links.filter(link => link.listingId === row.id);
    if (own.length === 0) return [{ ...base, itemCode: '', quantity: '' }];
    return own.map(link => ({
      ...base,
      itemCode: link.code,
      quantity: String(link.quantity),
    }));
  });
};

// The rows of one export, for the Business of the scope (the Admin only).
export const exportRowsFor = (
  db: TenantDatabase,
  scope: BusinessScope,
  kind: ExportKind,
) =>
  withBusiness(db, scope, context =>
    kind === 'items' ? exportItemRows(context) : exportPlatformRows(context),
  );
