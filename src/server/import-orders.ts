import 'server-only';

import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  IMPORT_ACTION,
  IMPORT_FILE_ERRORS,
  IMPORT_FILE_KIND,
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_ROWS,
  IMPORT_SOURCE_CODE,
  TIKTOK_ORDERS_FORMAT,
} from '@/constants';
import type {
  BusinessScope,
  ImportPlan,
  ImportPlanCounts,
  ImportPreview,
  ImportProblem,
  IncomingOrder,
  OrderOutcomeFields,
  StoredOrder,
} from '@/types';
import {
  buyerKeyOf,
  checkOrderRows,
  checkRowCount,
  incomingOrdersOf,
  lineKeyOf,
  planOrderImport,
  readFileType,
  readImportRows,
  type OrderFileRow,
} from '@/utils';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { recordPlatformListings, type PlatformLine } from './listings';
import {
  applyOrderStock,
  returnedOf,
  type OrderStockOrder,
} from './order-stock';
import { importBatch, orderLine, salesOrder } from './database/tables';
import { otherShopNameOf, requireShopConfirmed } from './import-shop-owner';
import { assertAdmin } from './module-access';
import { findShop } from './shops';
import { dayTextOf, periodOf } from '@/utils';

// The orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-IMP-6, Q-DUP-2). Every
// refusal happens before the first write: the file is checked as a whole, then the
// plan is written in one `withBusiness` transaction with the batch and its change-log
// entry. Lines are never deleted here (Q-DUP-2).

// A refused import, with the HTTP status the API answers and, for a row problem, the
// problems to show (row, column, reason).
export class ImportError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly problems: ImportProblem[] = [],
  ) {
    super(message);
  }
}

export type ImportOrdersInput = {
  shopId: string;
  fileName: string;
  fileSize: number;
  /** The sheet of an `.xlsx` file; null for a CSV file. */
  sheet: string | null;
  /** The file's text: a CSV file, or the CSV text of the chosen sheet of an `.xlsx` file. */
  text: string;
  /** The Admin confirmed the shop, needed for a shop's first import (Q-IMP-9). */
  confirmShop?: boolean;
};

export type ImportResult = {
  batchId: string;
  counts: ImportPlanCounts;
  /** Orders whose outcome could not be placed (spec Q-OUT-2), shown on the import page. */
  unclassifiedOrders: number;
};

type Context = BusinessContext;

// The size of the file as it is stored: the bytes of its text. The size the client
// declares is not trusted, so the server measures the text itself.
const byteSizeOf = (text: string) => new TextEncoder().encode(text).length;

// The file-level checks that need no row (Q-IMP-2, Q-IMP-4). The server checks them
// again: the browser's copy is not trusted.
const checkFile = (input: ImportOrdersInput) => {
  const type = readFileType(input.fileName);
  if (type === null)
    throw new ImportError(422, 'Only CSV or Excel files can be imported');
  if (type === 'xlsx' && !input.sheet)
    throw new ImportError(422, 'Choose the sheet to import');
  if (byteSizeOf(input.text) > IMPORT_MAX_BYTES)
    throw new ImportError(422, 'The file is larger than 10 MB');
};

const readRows = (text: string): OrderFileRow[] => {
  const read = readImportRows(text, TIKTOK_ORDERS_FORMAT);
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

// The stored orders of the shop that the file mentions, with their lines, keyed as the
// file keys them (Q-DUP-2).
const loadStoredOrders = async (
  { tx, businessId }: Context,
  shopId: string,
  platformOrderIds: string[],
): Promise<StoredOrder[]> => {
  const orders = await tx
    .select()
    .from(salesOrder)
    .where(
      and(
        eq(salesOrder.businessId, businessId),
        eq(salesOrder.shopId, shopId),
        inArray(salesOrder.platformOrderId, platformOrderIds),
      ),
    );
  if (orders.length === 0) return [];

  const lines = await tx
    .select()
    .from(orderLine)
    .where(
      and(
        eq(orderLine.businessId, businessId),
        inArray(
          orderLine.salesOrderId,
          orders.map(order => order.id),
        ),
      ),
    );

  return orders.map(order => ({
    id: order.id,
    platformOrderId: order.platformOrderId,
    header: {
      status: order.status,
      orderTime: order.orderTime.toISOString(),
    },
    lines: lines
      .filter(line => line.salesOrderId === order.id)
      .map(line => ({
        id: line.id,
        lineNo: line.lineNo,
        key: lineKeyOf(order.platformOrderId, line.sku, line.variation ?? ''),
        fields: {
          productName: line.productName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
        },
      })),
  }));
};

// The period of an orders file: the Vietnam days of the order times (spec Q-IMP-12).
const periodOfOrders = (incoming: IncomingOrder[]) =>
  periodOf(incoming.map(order => dayTextOf(new Date(order.header.orderTime))));

// Writes the plan: the batch first (its id marks every row it touches), then each
// order and line. Stored lines the file no longer has are not touched.
// The outcome columns of an order, as the table stores them (spec Q-OUT-1).
const orderOutcomeValues = (outcome: OrderOutcomeFields) => ({
  substatus: outcome.substatus,
  cancelReturnType: outcome.cancelReturnType,
  cancelledBy: outcome.cancelledBy,
  cancelReason: outcome.cancelReason,
  recipientProvince: outcome.recipientProvince,
  paymentMethod: outcome.paymentMethod,
  outcome: outcome.outcome,
});

const writePlan = async (
  context: Context,
  input: ImportOrdersInput,
  totalRows: number,
  incoming: IncomingOrder[],
  plan: ImportPlan,
  stored: StoredOrder[],
  buyerKeySecret: string,
): Promise<ImportResult> => {
  const { tx, businessId, userId } = context;
  // The repeat-buyer key of each order (T-149): a keyed hash, the username is not kept.
  const buyerKeys = new Map(
    await Promise.all(
      incoming.map(
        async order =>
          [
            order.platformOrderId,
            await buyerKeyOf(buyerKeySecret, {
              businessId,
              platform: TIKTOK_ORDERS_FORMAT.platform,
              username: order.buyerUsername ?? '',
            }),
          ] as const,
      ),
    ),
  );
  const previousStatus = new Map(
    stored.map(order => [order.platformOrderId, order.header.status]),
  );
  const stockOrders: OrderStockOrder[] = [];
  const period = periodOfOrders(incoming);
  const [batch] = await tx
    .insert(importBatch)
    .values({
      businessId,
      shopId: input.shopId,
      fileKind: IMPORT_FILE_KIND,
      fileName: input.fileName,
      fileSize: byteSizeOf(input.text),
      sheet: input.sheet,
      totalRows,
      newRows: plan.counts.new,
      updatedRows: plan.counts.updated,
      unchangedRows: plan.counts.unchanged,
      periodStart: period?.start ?? null,
      periodEnd: period?.end ?? null,
      status: 'completed',
      importedBy: userId,
    })
    .returning({ id: importBatch.id });

  const newPlatformLines: PlatformLine[] = [];
  for (const [index, planned] of plan.orders.entries()) {
    const order = incoming[index];
    const linesByRow = new Map(order.lines.map(line => [line.row, line]));

    const stockLines: OrderStockOrder['lines'] = [];
    let orderId = planned.storedId;
    if (orderId === null) {
      const [created] = await tx
        .insert(salesOrder)
        .values({
          businessId,
          shopId: input.shopId,
          platformOrderId: order.platformOrderId,
          orderTime: new Date(order.header.orderTime),
          status: order.header.status,
          buyerNote: null,
          buyerKey: buyerKeys.get(order.platformOrderId) ?? null,
          sourceCode: IMPORT_SOURCE_CODE,
          importId: batch.id,
          creatorHandle: order.creatorHandle,
          orderChannel: order.orderChannel,
          ...orderOutcomeValues(order.outcome),
        })
        .returning({ id: salesOrder.id });
      orderId = created.id;
    } else if (planned.headerChanged) {
      await tx
        .update(salesOrder)
        .set({
          status: order.header.status,
          orderTime: new Date(order.header.orderTime),
          importId: batch.id,
          // Q-DUP-3 (a): a file that updates a manual entry makes it an import record,
          // so it is no longer edited by hand (T-139).
          sourceCode: IMPORT_SOURCE_CODE,
        })
        .where(
          and(
            eq(salesOrder.businessId, businessId),
            eq(salesOrder.id, orderId),
          ),
        );
    }
    // The outcome, the creator handle and the order channel are recalculated on every import
    // of a stored order (spec Q-OUT-1 and the T-139 design, Q5): a later file can change them
    // without a status change.
    if (planned.storedId !== null) {
      await tx
        .update(salesOrder)
        .set({
          ...orderOutcomeValues(order.outcome),
          creatorHandle: order.creatorHandle,
          orderChannel: order.orderChannel,
          // A re-import fills the key of an order stored before it existed (T-149, Q-CUS-3):
          // a stored key is kept, and a file with no username keeps the stored key too.
          buyerKey: sql`coalesce(${salesOrder.buyerKey}, ${buyerKeys.get(order.platformOrderId) ?? null})`,
        })
        .where(
          and(
            eq(salesOrder.businessId, businessId),
            eq(salesOrder.id, orderId),
          ),
        );
    }

    for (const line of planned.lines) {
      const incomingLine = linesByRow.get(line.row);
      if (!incomingLine) continue;
      const { fields } = incomingLine;

      let lineId = line.storedId;
      if (line.change === 'new') {
        const [createdLine] = await tx
          .insert(orderLine)
          .values({
            businessId,
            salesOrderId: orderId,
            lineNo: line.lineNo,
            sku: incomingLine.sku,
            productName: fields.productName,
            variation: incomingLine.variation,
            quantity: fields.quantity,
            unitPrice: fields.unitPrice,
            discount: fields.discount,
            sourceCode: IMPORT_SOURCE_CODE,
            importId: batch.id,
            raw: incomingLine.raw,
          })
          .returning({ id: orderLine.id });
        lineId = createdLine.id;
        newPlatformLines.push({
          platformSkuId: incomingLine.sku,
          sellerSku: incomingLine.raw['Seller SKU'] || null,
          name: fields.productName ?? incomingLine.sku,
          variation: incomingLine.variation,
        });
      } else if (line.change === 'updated' && line.storedId !== null) {
        await tx
          .update(orderLine)
          .set({
            productName: fields.productName,
            variation: incomingLine.variation,
            quantity: fields.quantity,
            unitPrice: fields.unitPrice,
            discount: fields.discount,
            importId: batch.id,
            raw: incomingLine.raw,
          })
          .where(
            and(
              eq(orderLine.businessId, businessId),
              eq(orderLine.id, line.storedId),
            ),
          );
      }
      if (lineId !== null)
        stockLines.push({
          orderLineId: lineId,
          platformSkuId: incomingLine.sku,
          quantity: fields.quantity,
          returnedQuantity: returnedOf(incomingLine.raw),
        });
    }
    stockOrders.push({
      salesOrderId: orderId,
      orderTime: new Date(order.header.orderTime),
      previousStatus: previousStatus.get(order.platformOrderId) ?? null,
      status: order.header.status,
      lines: stockLines.splice(0),
    });
  }

  await applyOrderStock(context, input.shopId, stockOrders);
  await recordPlatformListings(context, input.shopId, newPlatformLines);

  await recordChange(context, {
    action: IMPORT_ACTION,
    recordType: 'import',
    recordId: batch.id,
    after: {
      shopId: input.shopId,
      fileName: input.fileName,
      totalRows,
      new: plan.counts.new,
      updated: plan.counts.updated,
      unchanged: plan.counts.unchanged,
      notInFile: plan.counts.notInFile,
    },
  });

  return {
    batchId: batch.id,
    counts: plan.counts,
    unclassifiedOrders: incoming.filter(
      order => order.outcome.outcome === 'unclassified',
    ).length,
  };
};

// Imports one TikTok Shop orders file into a shop (Admin only). The shop must belong
// to the caller's Business (404 otherwise) and be active (422).
type Planned = {
  rows: OrderFileRow[];
  incoming: IncomingOrder[];
  plan: ImportPlan;
  stored: StoredOrder[];
};

// The checks and the plan of a file, without a write: the preview and the import share it.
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
  const check = checkOrderRows(rows);
  if (!check.ok)
    throw new ImportError(
      422,
      'The file has rows that cannot be imported',
      check.problems,
    );

  const incoming = incomingOrdersOf(rows);
  const owner = await otherShopNameOf(
    context,
    input.shopId,
    incoming.map(order => order.platformOrderId),
  );
  if (owner)
    throw new ImportError(
      422,
      `This file holds orders of ${owner}, not this shop. Choose that shop.`,
    );
  const stored = await loadStoredOrders(
    context,
    input.shopId,
    incoming.map(order => order.platformOrderId),
  );
  return { rows, incoming, plan: planOrderImport(incoming, stored), stored };
};

// What the import would do, read-only (spec Q-IMP-3): the counts of every row, and the
// first rows in file order. Refuses the same files the import refuses.
export const previewTiktokOrdersImport = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
): Promise<ImportPreview> =>
  withBusiness(db, scope, async context => {
    const { incoming, plan } = await planFor(context, input);
    const incomingByRow = new Map(
      incoming.flatMap(order =>
        order.lines.map(line => [
          line.row,
          {
            sku: line.sku,
            after: { header: order.header, fields: line.fields },
          },
        ]),
      ),
    );
    const rows = plan.orders
      .flatMap(order =>
        order.lines.flatMap(line => {
          const incomingLine = incomingByRow.get(line.row);
          if (!incomingLine) return [];
          return [
            {
              row: line.row,
              platformOrderId: order.platformOrderId,
              sku: incomingLine.sku,
              change: line.change,
              before: line.stored,
              after: incomingLine.after,
            },
          ];
        }),
      )
      .sort((a, b) => a.row - b.row)
      .slice(0, IMPORT_PREVIEW_ROWS);
    return { counts: plan.counts, period: periodOfOrders(incoming), rows };
  });

export const importTiktokOrders = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ImportOrdersInput,
  buyerKeySecret: string,
): Promise<ImportResult> =>
  withBusiness(db, scope, async context => {
    const { rows, incoming, plan, stored } = await planFor(context, input);
    const problem = await requireShopConfirmed(
      context,
      input.shopId,
      input.confirmShop === true,
    );
    if (problem) throw new ImportError(422, problem);
    return writePlan(
      context,
      input,
      rows.length,
      incoming,
      plan,
      stored,
      buyerKeySecret,
    );
  });
