import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  IMPORT_ACTION,
  IMPORT_AFFILIATE_FILE_KIND,
  IMPORT_FILE_ERRORS,
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_ROWS,
  IMPORT_SOURCE_CODE,
  TIKTOK_AFFILIATE_FORMAT,
} from '@/constants';
import type {
  BusinessScope,
  ImportPeriod,
  ImportPlanCounts,
  SettlementPreviewRow,
} from '@/types';
import {
  affiliateLinesOf,
  checkAffiliateRows,
  checkRowCount,
  periodOf,
  readFileType,
  readImportRows,
  type AffiliateLine,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { affiliateLine, importBatch } from './database/tables';
import { assertAdmin } from './module-access';
import { ImportError, type ImportOrdersInput } from './import-orders';
import { otherShopNameOf, requireShopConfirmed } from './import-shop-owner';
import { findShop } from './shops';

// The affiliate orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-DUP-1). A line is
// one SKU of an order paid to a creator and is keyed by shop, order id and SKU. A stored
// line with the same key is updated when a commission changed. Nothing is deleted here
// (the app role has no DELETE).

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

const readRows = (text: string) => {
  const read = readImportRows(text, TIKTOK_AFFILIATE_FORMAT);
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

const keyOf = (orderId: string, sku: string) => [orderId, sku].join('\u001f');

// A stored affiliate line, as the comparison needs it.
type Stored = {
  id: string;
  paidAmount: number | null;
  commissionEstimate: number | null;
  commissionActual: number | null;
  shopAdCommissionEstimate: number | null;
  shopAdCommissionActual: number | null;
  paidDate: string | null;
};

const loadStored = async (
  { tx, businessId }: Context,
  shopId: string,
  orderIds: string[],
): Promise<Map<string, Stored>> => {
  const stored = new Map<string, Stored>();
  if (orderIds.length === 0) return stored;
  const rows = await tx
    .select({
      id: affiliateLine.id,
      platformOrderId: affiliateLine.platformOrderId,
      skuId: affiliateLine.skuId,
      paidAmount: affiliateLine.paidAmount,
      commissionEstimate: affiliateLine.commissionEstimate,
      commissionActual: affiliateLine.commissionActual,
      shopAdCommissionEstimate: affiliateLine.shopAdCommissionEstimate,
      shopAdCommissionActual: affiliateLine.shopAdCommissionActual,
      paidDate: affiliateLine.paidDate,
    })
    .from(affiliateLine)
    .where(
      and(
        eq(affiliateLine.businessId, businessId),
        eq(affiliateLine.shopId, shopId),
        inArray(affiliateLine.platformOrderId, orderIds),
      ),
    );
  for (const row of rows) {
    stored.set(keyOf(row.platformOrderId, row.skuId), {
      id: row.id,
      paidAmount: row.paidAmount,
      commissionEstimate: row.commissionEstimate,
      commissionActual: row.commissionActual,
      shopAdCommissionEstimate: row.shopAdCommissionEstimate,
      shopAdCommissionActual: row.shopAdCommissionActual,
      paidDate: row.paidDate,
    });
  }
  return stored;
};

// Whether a stored line already holds the values of the file line.
const sameAs = (stored: Stored, line: AffiliateLine) =>
  stored.paidAmount === line.paidAmount &&
  stored.commissionEstimate === line.commissionEstimate &&
  stored.commissionActual === line.commissionActual &&
  stored.shopAdCommissionEstimate === line.shopAdCommissionEstimate &&
  stored.shopAdCommissionActual === line.shopAdCommissionActual &&
  stored.paidDate === line.paidDate;

const changeOf = (
  line: AffiliateLine,
  stored: Map<string, Stored>,
): 'new' | 'updated' | 'unchanged' => {
  const found = stored.get(keyOf(line.platformOrderId, line.skuId));
  if (!found) return 'new';
  return sameAs(found, line) ? 'unchanged' : 'updated';
};

const countsOf = (
  lines: AffiliateLine[],
  stored: Map<string, Stored>,
): ImportPlanCounts => {
  const counts = {
    total: lines.length,
    new: 0,
    updated: 0,
    unchanged: 0,
    notInFile: 0,
  };
  for (const line of lines) {
    const change = changeOf(line, stored);
    if (change === 'new') counts.new += 1;
    else if (change === 'updated') counts.updated += 1;
    else counts.unchanged += 1;
  }
  return counts;
};

type Planned = {
  rowCount: number;
  period: ImportPeriod | null;
  lines: AffiliateLine[];
  stored: Map<string, Stored>;
};

const planFor = async (
  context: Context,
  input: ImportOrdersInput,
): Promise<Planned> => {
  await assertAdmin(context);
  const target = await findShop(context, input.shopId);
  if (target.status !== 'active')
    throw new ImportError(422, 'This shop is inactive');

  checkFile(input);
  const rows = readRows(input.text);
  const check = checkAffiliateRows(rows);
  if (!check.ok)
    throw new ImportError(
      422,
      'The file has rows that cannot be imported',
      check.problems,
    );

  const lines = affiliateLinesOf(rows);
  const owner = await otherShopNameOf(
    context,
    input.shopId,
    lines.map(line => line.platformOrderId),
  );
  if (owner)
    throw new ImportError(
      422,
      `This file holds orders of ${owner}, not this shop. Choose that shop.`,
    );
  const stored = await loadStored(
    context,
    input.shopId,
    lines.map(line => line.platformOrderId),
  );
  return {
    rowCount: rows.length,
    period: periodOf(lines.map(line => line.orderDay)),
    lines,
    stored,
  };
};

// The commission a preview shows: the actual one when the file has it, else the estimate.
const previewAmountOf = (line: AffiliateLine) =>
  line.commissionActual ?? line.commissionEstimate ?? 0;

// What the import would do, read-only: the counts of every row and the first rows.
export const previewTiktokAffiliateImport = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{
  counts: ImportPlanCounts;
  period: ImportPeriod | null;
  settlementRows: SettlementPreviewRow[];
}> =>
  withBusiness(db, scope, async context => {
    const { lines, period, stored } = await planFor(context, input);
    return {
      counts: countsOf(lines, stored),
      period,
      settlementRows: lines.slice(0, IMPORT_PREVIEW_ROWS).map(line => ({
        row: line.row,
        platformOrderId: line.platformOrderId,
        date: line.paidDate,
        amount: previewAmountOf(line),
        change: changeOf(line, stored),
      })),
    };
  });

export const importTiktokAffiliate = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{ batchId: string; counts: ImportPlanCounts }> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId, userId } = context;
    const { rowCount, period, lines, stored } = await planFor(context, input);
    const problem = await requireShopConfirmed(
      context,
      input.shopId,
      input.confirmShop === true,
    );
    if (problem) throw new ImportError(422, problem);
    const counts = countsOf(lines, stored);

    const [batch] = await tx
      .insert(importBatch)
      .values({
        businessId,
        shopId: input.shopId,
        fileKind: IMPORT_AFFILIATE_FILE_KIND,
        periodStart: period?.start ?? null,
        periodEnd: period?.end ?? null,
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

    for (const line of lines) {
      const found = stored.get(keyOf(line.platformOrderId, line.skuId));
      const values = {
        productName: line.productName,
        skuName: line.skuName,
        orderStatus: line.orderStatus,
        creatorName: line.creatorName,
        paidAmount: line.paidAmount,
        commissionEstimate: line.commissionEstimate,
        commissionActual: line.commissionActual,
        shopAdCommissionEstimate: line.shopAdCommissionEstimate,
        shopAdCommissionActual: line.shopAdCommissionActual,
        paidDate: line.paidDate,
        importId: batch.id,
        raw: line.raw,
      };
      if (!found) {
        await tx.insert(affiliateLine).values({
          ...values,
          businessId,
          shopId: input.shopId,
          platformOrderId: line.platformOrderId,
          skuId: line.skuId,
          sourceCode: IMPORT_SOURCE_CODE,
        });
      } else if (!sameAs(found, line)) {
        await tx
          .update(affiliateLine)
          .set({ ...values, updatedAt: sql`now()` })
          .where(
            and(
              eq(affiliateLine.businessId, businessId),
              eq(affiliateLine.id, found.id),
            ),
          );
      }
    }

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
