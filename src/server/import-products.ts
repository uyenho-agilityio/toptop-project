import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  IMPORT_ACTION,
  IMPORT_FILE_ERRORS,
  IMPORT_MAX_BYTES,
  IMPORT_PRODUCTS_FILE_KIND,
  TIKTOK_PRODUCTS_FORMAT,
} from '@/constants';
import type { BusinessScope, ImportPlanCounts } from '@/types';
import {
  checkProductRows,
  checkRowCount,
  productChangeOf,
  productLinesOf,
  readFileType,
  warehousesTextOf,
  readImportRows,
  type ProductChange,
  type ProductLine,
  type StoredProduct,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { importBatch, listing } from './database/tables';
import { createEstimatesOnImport } from './unit-cost-estimate';
import { assertAdmin } from './module-access';
import { ImportError, type ImportOrdersInput } from './import-orders';
import { requireShopConfirmed } from './import-shop-owner';
import { recordPlatformListings } from './listings';
import { findShop } from './shops';

// The platform product file import (T-135, spec m3-catalog, Q-MAP-1, Q-MAP-3, Q-MAP-5,
// P-CAT-1). One row is one platform SKU, keyed by shop and `sku_id`. A new SKU creates a
// pending listing, with a draft item unless it is a suggested combo (Q-MAP-4), or linked at
// once when P-CAT-1 allows. A stored SKU is updated when a value changed, and keeps its
// status. Price and stock are kept in the listing's raw row only. Nothing is deleted here.

type Context = BusinessContext;

const byteSizeOf = (text: string) => new TextEncoder().encode(text).length;

const checkFile = (input: ImportOrdersInput) => {
  const type = readFileType(input.fileName);
  if (type === null)
    throw new ImportError(422, 'Only CSV or Excel files can be imported');
  if (type === 'xlsx' && !input.sheet)
    throw new ImportError(422, 'Choose the sheet to import');
  if (byteSizeOf(input.text) > IMPORT_MAX_BYTES)
    throw new ImportError(422, 'The file is larger than 10 MB');
};

const readLines = (text: string) => {
  const read = readImportRows(text, TIKTOK_PRODUCTS_FORMAT);
  if (!read.ok) {
    if (read.missing.length > 0)
      throw new ImportError(
        422,
        `The file is missing a required column: ${read.missing.join(', ')}.`,
      );
    throw new ImportError(422, 'The file cannot be read as CSV');
  }
  const rowError = checkRowCount(read.rows.length);
  if (rowError === IMPORT_FILE_ERRORS.noRows)
    throw new ImportError(422, 'The file has no data rows');
  if (rowError !== null)
    throw new ImportError(422, 'The file has more rows than one import takes');
  return read.rows;
};

// The stored platform products of the shop with these SKU ids, as the comparison needs
// them. Price and status come from the raw row; a listing from an order file has none.
const loadStored = async (
  { tx, businessId }: Context,
  shopId: string,
  skuIds: string[],
): Promise<Map<string, StoredProduct>> => {
  const stored = new Map<string, StoredProduct>();
  if (skuIds.length === 0) return stored;
  const rows = await tx
    .select()
    .from(listing)
    .where(
      and(
        eq(listing.businessId, businessId),
        eq(listing.shopId, shopId),
        inArray(listing.platformSkuId, skuIds),
      ),
    );
  for (const row of rows) {
    const raw = (row.raw ?? null) as Record<string, string> | null;
    stored.set(row.platformSkuId, {
      name: row.name,
      variation: row.variation,
      sellerSku: row.sellerSku,
      price: raw?.price ?? null,
      status: raw?.product_status ?? null,
      warehouses: warehousesTextOf(raw ?? {}),
    });
  }
  return stored;
};

type Planned = {
  rowCount: number;
  lines: ProductLine[];
  changes: ProductChange[];
  stored: Map<string, StoredProduct>;
};

const planFor = async (
  context: Context,
  input: ImportOrdersInput,
): Promise<Planned> => {
  await assertAdmin(context);
  const target = await findShop(context, input.shopId);
  if (target.status !== 'active')
    throw new ImportError(422, 'This shop is inactive');
  // Only platforms with a template file are supported in M3 (spec m3-catalog, T-135).
  if (target.platformCode !== TIKTOK_PRODUCTS_FORMAT.platform)
    throw new ImportError(
      422,
      'Product files are supported for TikTok Shop only',
    );

  checkFile(input);
  const rows = readLines(input.text);
  const check = checkProductRows(rows);
  if (!check.ok)
    throw new ImportError(
      422,
      'The file has rows that cannot be imported',
      check.problems,
    );

  const lines = productLinesOf(rows);
  const stored = await loadStored(
    context,
    input.shopId,
    lines.map(line => line.platformSkuId),
  );
  const changes = lines.map(line =>
    productChangeOf(line, stored.get(line.platformSkuId)),
  );
  return { rowCount: rows.length, lines, changes, stored };
};

const countsOf = (changes: ProductChange[]): ImportPlanCounts => {
  const counts = {
    total: changes.length,
    new: 0,
    updated: 0,
    unchanged: 0,
    notInFile: 0,
  };
  for (const change of changes) {
    if (change === 'new') counts.new += 1;
    else if (change === 'updated') counts.updated += 1;
    else counts.unchanged += 1;
  }
  return counts;
};

export const previewTiktokProductsImport = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{ counts: ImportPlanCounts; period: null }> =>
  withBusiness(db, scope, async context => {
    const { changes } = await planFor(context, input);
    // A products file covers no period (spec Q-IMP-12).
    return { counts: countsOf(changes), period: null };
  });

export const importTiktokProducts = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{ batchId: string; counts: ImportPlanCounts }> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId, userId } = context;
    const { rowCount, lines, changes } = await planFor(context, input);
    const problem = await requireShopConfirmed(
      context,
      input.shopId,
      input.confirmShop === true,
    );
    if (problem) throw new ImportError(422, problem);
    const counts = countsOf(changes);

    const [batch] = await tx
      .insert(importBatch)
      .values({
        businessId,
        shopId: input.shopId,
        fileKind: IMPORT_PRODUCTS_FILE_KIND,
        fileName: input.fileName,
        fileSize: byteSizeOf(input.text),
        sheet: input.sheet,
        totalRows: rowCount,
        newRows: counts.new,
        updatedRows: counts.updated,
        unchangedRows: counts.unchanged,
        status: 'completed',
        importedBy: userId,
      })
      .returning({ id: importBatch.id });

    const fresh = lines.filter((_, index) => changes[index] === 'new');
    await recordPlatformListings(
      context,
      input.shopId,
      fresh.map(line => ({
        platformSkuId: line.platformSkuId,
        sellerSku: line.sellerSku,
        name: line.name,
        variation: line.variation,
      })),
    );

    // New and updated SKUs get their values written; a listing's status is left as it is.
    for (const [index, line] of lines.entries()) {
      if (changes[index] === 'unchanged') continue;
      await tx
        .update(listing)
        .set({
          name: line.name,
          variation: line.variation,
          sellerSku: line.sellerSku,
          raw: line.raw,
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(listing.businessId, businessId),
            eq(listing.shopId, input.shopId),
            eq(listing.platformSkuId, line.platformSkuId),
          ),
        );
    }

    // Estimated unit cost for items with no receipt yet (T-157, P-VAL-5).
    await createEstimatesOnImport(context, input.shopId);

    await recordChange(context, {
      action: IMPORT_ACTION,
      recordType: 'import',
      recordId: batch.id,
      after: {
        shopId: input.shopId,
        fileName: input.fileName,
        totalRows: rowCount,
        new: counts.new,
        updated: counts.updated,
        unchanged: counts.unchanged,
      },
    });

    return { batchId: batch.id, counts };
  });
