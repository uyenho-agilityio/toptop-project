import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  IMPORT_ACTION,
  IMPORT_FILE_ERRORS,
  IMPORT_INCOME_FILE_KIND,
  IMPORT_PREVIEW_ROWS,
  IMPORT_MAX_BYTES,
  IMPORT_SOURCE_CODE,
  TIKTOK_INCOME_FORMAT,
} from '@/constants';
import type {
  BusinessScope,
  ImportPeriod,
  ImportPlanCounts,
  SettlementPreviewRow,
} from '@/types';
import {
  checkIncomeRows,
  checkRowCount,
  incomeLinesOf,
  periodOf,
  readFileType,
  readImportRows,
  type IncomeLine,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { importBatch, settlementLine } from './database/tables';
import { assertAdmin } from './module-access';
import { ImportError, type ImportOrdersInput } from './import-orders';
import { otherShopNameOf, requireShopConfirmed } from './import-shop-owner';
import { findShop } from './shops';

// The settlement (income) import (T-37, spec m2-import-entry, Q-IMP-3, Q-IMP-7,
// Q-DUP-2). Like the orders import, every refusal happens before the first write, and
// the batch, its rows and its change-log entry are written in one `withBusiness`
// transaction. A line already stored with the same order, settled date and amount is
// unchanged; no line is deleted here (the app role has no DELETE).

type Context = BusinessContext;

const byteSizeOf = (text: string) => new TextEncoder().encode(text).length;

// The file-level checks that need no row (Q-IMP-2, Q-IMP-4), run again on the server.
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
  const read = readImportRows(text, TIKTOK_INCOME_FORMAT);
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

// The key of a settled line as stored: order, settled date and settled amount.
const storedKeyOf = (orderId: string, settledDate: string, netAmount: number) =>
  [orderId, settledDate, String(netAmount)].join('\u001f');

// The stored settled lines of the shop that the file mentions, by their key.
const loadStoredKeys = async (
  { tx, businessId }: Context,
  shopId: string,
  orderIds: string[],
): Promise<Set<string>> => {
  if (orderIds.length === 0) return new Set();
  const rows = await tx
    .select({
      platformOrderId: settlementLine.platformOrderId,
      settledDate: settlementLine.settledDate,
      netAmount: settlementLine.netAmount,
    })
    .from(settlementLine)
    .where(
      and(
        eq(settlementLine.businessId, businessId),
        eq(settlementLine.shopId, shopId),
        eq(settlementLine.settlementStatus, 'settled'),
        sql`${settlementLine.settlementId} is null`,
        inArray(settlementLine.platformOrderId, orderIds),
      ),
    );
  return new Set(
    rows.flatMap(row =>
      row.platformOrderId === null || row.settledDate === null
        ? []
        : [storedKeyOf(row.platformOrderId, row.settledDate, row.netAmount)],
    ),
  );
};

export type IncomeCounts = ImportPlanCounts;

// The lines the file would add (new) and the ones it already holds (unchanged).
const countsOf = (lines: IncomeLine[], stored: Set<string>): IncomeCounts => {
  const counts = {
    total: lines.length,
    new: 0,
    updated: 0,
    unchanged: 0,
    notInFile: 0,
  };
  for (const line of lines) {
    const key = storedKeyOf(
      line.platformOrderId,
      line.settledDate,
      line.netAmount,
    );
    if (stored.has(key)) counts.unchanged += 1;
    else counts.new += 1;
  }
  return counts;
};

type Planned = {
  rowCount: number;
  lines: IncomeLine[];
  stored: Set<string>;
};

// The checks of a file, without a write: the preview and the import share it.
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
  const check = checkIncomeRows(rows);
  if (!check.ok)
    throw new ImportError(
      422,
      'The file has rows that cannot be imported',
      check.problems,
    );

  const lines = incomeLinesOf(rows);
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
  const stored = await loadStoredKeys(
    context,
    input.shopId,
    lines.map(line => line.platformOrderId),
  );
  return { rowCount: rows.length, lines, stored };
};

// What the import would do, read-only: the counts of every row.
export const previewTiktokIncomeImport = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{
  counts: IncomeCounts;
  period: ImportPeriod | null;
  settlementRows: SettlementPreviewRow[];
}> =>
  withBusiness(db, scope, async context => {
    const { lines, stored } = await planFor(context, input);
    return {
      counts: countsOf(lines, stored),
      period: periodOf(lines.map(line => line.settledDate)),
      settlementRows: lines.slice(0, IMPORT_PREVIEW_ROWS).map(line => ({
        row: line.row,
        platformOrderId: line.platformOrderId,
        date: line.settledDate,
        amount: line.netAmount,
        change: stored.has(
          storedKeyOf(line.platformOrderId, line.settledDate, line.netAmount),
        )
          ? 'unchanged'
          : 'new',
      })),
    };
  });

export const importTiktokIncome = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<{ batchId: string; counts: IncomeCounts }> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId, userId } = context;
    const { rowCount, lines, stored } = await planFor(context, input);
    const problem = await requireShopConfirmed(
      context,
      input.shopId,
      input.confirmShop === true,
    );
    if (problem) throw new ImportError(422, problem);
    const counts = countsOf(lines, stored);
    const period = periodOf(lines.map(line => line.settledDate));

    const [batch] = await tx
      .insert(importBatch)
      .values({
        businessId,
        shopId: input.shopId,
        fileKind: IMPORT_INCOME_FILE_KIND,
        fileName: input.fileName,
        fileSize: byteSizeOf(input.text),
        sheet: input.sheet,
        totalRows: rowCount,
        periodStart: period?.start ?? null,
        periodEnd: period?.end ?? null,
        newRows: counts.new,
        updatedRows: counts.updated,
        unchangedRows: counts.unchanged,
        status: 'completed',
        importedBy: userId,
      })
      .returning({ id: importBatch.id });

    for (const line of lines) {
      const key = storedKeyOf(
        line.platformOrderId,
        line.settledDate,
        line.netAmount,
      );
      if (stored.has(key)) continue;
      await tx.insert(settlementLine).values({
        businessId,
        shopId: input.shopId,
        settlementId: null,
        settledDate: line.settledDate,
        settlementStatus: 'settled',
        platformOrderId: line.platformOrderId,
        lineReference: null,
        grossAmount: line.grossAmount,
        platformFee: line.platformFee,
        transactionFee: line.transactionFee,
        shippingFee: line.shippingFee,
        withheldTax: line.withheldTax,
        netAmount: line.netAmount,
        sourceCode: IMPORT_SOURCE_CODE,
        importId: batch.id,
        raw: line.raw,
      });
      stored.add(key);
    }

    // A settled order replaces its unsettled lines: they are marked, not deleted.
    const settledOrders = [...new Set(lines.map(line => line.platformOrderId))];
    if (settledOrders.length > 0)
      await tx
        .update(settlementLine)
        .set({
          settlementStatus: 'replaced',
          importId: batch.id,
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(settlementLine.businessId, businessId),
            eq(settlementLine.shopId, input.shopId),
            eq(settlementLine.settlementStatus, 'unsettled'),
            inArray(settlementLine.platformOrderId, settledOrders),
          ),
        );

    await recordChange(context, {
      action: IMPORT_ACTION,
      recordType: 'import',
      recordId: batch.id,
      after: {
        shopId: input.shopId,
        fileName: input.fileName,
        totalRows: rowCount,
        new: counts.new,
        unchanged: counts.unchanged,
      },
    });

    return { batchId: batch.id, counts };
  });
