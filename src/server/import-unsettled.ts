import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  IMPORT_ACTION,
  IMPORT_FILE_ERRORS,
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_ROWS,
  IMPORT_SOURCE_CODE,
  IMPORT_UNSETTLED_FILE_KIND,
  TIKTOK_UNSETTLED_FORMAT,
} from '@/constants';
import type {
  BusinessScope,
  ImportPeriod,
  ImportPlanCounts,
  SettlementPreviewRow,
} from '@/types';
import {
  checkRowCount,
  checkUnsettledRows,
  periodOf,
  readFileType,
  readImportRows,
  unsettledLinesOf,
  type UnsettledLine,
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

// The unsettled-orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-IMP-7, Q-DUP-2).
// Its rows are estimates of orders that have not settled. A line is keyed by shop,
// order id and SKU; a stored line with the same key is updated when an estimate changed.
// Nothing is deleted here (the app role has no DELETE).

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
  const read = readImportRows(text, TIKTOK_UNSETTLED_FORMAT);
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

// The orders of the shop that already have a settled line.
const loadSettledOrders = async (
  { tx, businessId }: Context,
  shopId: string,
  orderIds: string[],
): Promise<Set<string>> => {
  if (orderIds.length === 0) return new Set();
  const rows = await tx
    .select({ platformOrderId: settlementLine.platformOrderId })
    .from(settlementLine)
    .where(
      and(
        eq(settlementLine.businessId, businessId),
        eq(settlementLine.shopId, shopId),
        eq(settlementLine.settlementStatus, 'settled'),
        inArray(settlementLine.platformOrderId, orderIds),
      ),
    );
  return new Set(
    rows.flatMap(row =>
      row.platformOrderId === null ? [] : [row.platformOrderId],
    ),
  );
};

const keyOf = (orderId: string, sku: string) => [orderId, sku].join('\u001f');

// A stored unsettled line, as the comparison needs it.
type Stored = {
  id: string;
  key: string;
  netAmount: number;
  grossAmount: number | null;
  platformFee: number | null;
  expectedSettleDate: string | null;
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
      id: settlementLine.id,
      platformOrderId: settlementLine.platformOrderId,
      lineReference: settlementLine.lineReference,
      netAmount: settlementLine.netAmount,
      grossAmount: settlementLine.grossAmount,
      platformFee: settlementLine.platformFee,
      expectedSettleDate: settlementLine.expectedSettleDate,
    })
    .from(settlementLine)
    .where(
      and(
        eq(settlementLine.businessId, businessId),
        eq(settlementLine.shopId, shopId),
        eq(settlementLine.settlementStatus, 'unsettled'),
        inArray(settlementLine.platformOrderId, orderIds),
      ),
    );
  for (const row of rows) {
    if (row.platformOrderId === null || row.lineReference === null) continue;
    stored.set(keyOf(row.platformOrderId, row.lineReference), {
      id: row.id,
      key: keyOf(row.platformOrderId, row.lineReference),
      netAmount: row.netAmount,
      grossAmount: row.grossAmount,
      platformFee: row.platformFee,
      expectedSettleDate: row.expectedSettleDate,
    });
  }
  return stored;
};

// Whether a stored line already holds the values of the file line.
const sameAs = (stored: Stored, line: UnsettledLine) =>
  stored.netAmount === line.netAmount &&
  stored.grossAmount === line.grossAmount &&
  stored.platformFee === line.platformFee &&
  stored.expectedSettleDate === line.expectedSettleDate;

const countsOf = (
  lines: UnsettledLine[],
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
    const found = stored.get(keyOf(line.platformOrderId, line.lineReference));
    if (!found) counts.new += 1;
    else if (sameAs(found, line)) counts.unchanged += 1;
    else counts.updated += 1;
  }
  return counts;
};

type Planned = {
  rowCount: number;
  /** The period of every row of the file, settled orders included (T-148). */
  period: ImportPeriod | null;
  lines: UnsettledLine[];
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
  const check = checkUnsettledRows(rows);
  if (!check.ok)
    throw new ImportError(
      422,
      'The file has rows that cannot be imported',
      check.problems,
    );

  const settled = await loadSettledOrders(
    context,
    input.shopId,
    unsettledLinesOf(rows).map(line => line.platformOrderId),
  );
  // An order that already settled is final: its unsettled lines are not written.
  const lines = unsettledLinesOf(rows).filter(
    line => !settled.has(line.platformOrderId),
  );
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
    period: periodOf(
      unsettledLinesOf(rows).map(line => line.expectedSettleDate),
    ),
    lines,
    stored,
  };
};

export const previewTiktokUnsettledImport = (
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
      settlementRows: lines.slice(0, IMPORT_PREVIEW_ROWS).map(line => {
        const found = stored.get(
          keyOf(line.platformOrderId, line.lineReference),
        );
        return {
          row: line.row,
          platformOrderId: line.platformOrderId,
          date: line.expectedSettleDate,
          amount: line.netAmount,
          change: !found
            ? 'new'
            : sameAs(found, line)
              ? 'unchanged'
              : 'updated',
        };
      }),
    };
  });

export const importTiktokUnsettled = (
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
        fileKind: IMPORT_UNSETTLED_FILE_KIND,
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
      const found = stored.get(keyOf(line.platformOrderId, line.lineReference));
      const values = {
        grossAmount: line.grossAmount,
        platformFee: line.platformFee,
        netAmount: line.netAmount,
        expectedSettleDate: line.expectedSettleDate,
        importId: batch.id,
        raw: line.raw,
      };
      if (!found) {
        await tx.insert(settlementLine).values({
          ...values,
          businessId,
          shopId: input.shopId,
          settlementId: null,
          settledDate: null,
          settlementStatus: 'unsettled',
          platformOrderId: line.platformOrderId,
          lineReference: line.lineReference,
          sourceCode: IMPORT_SOURCE_CODE,
        });
      } else if (!sameAs(found, line)) {
        await tx
          .update(settlementLine)
          .set({ ...values, updatedAt: sql`now()` })
          .where(
            and(
              eq(settlementLine.businessId, businessId),
              eq(settlementLine.id, found.id),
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
