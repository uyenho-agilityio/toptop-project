import 'server-only';

import { and, eq, sql } from 'drizzle-orm';
import {
  MANUAL_ENTRY_ACTION,
  MANUAL_ENTRY_SOURCE_CODE,
  MANUAL_ORDER_OUTCOMES,
  MANUAL_ORDER_UPDATE_ACTION,
  type ManualEntryRecordType,
  type ManualOrderOutcome,
} from '@/constants';
import type { OrderStatus } from '@/types';
import type {
  AdSpendEntry,
  ManualEntryInput,
  OrderEntry,
  SettlementLineEntry,
} from '@/schemas';
import { isEndedOrder } from '@/utils';
import type { BusinessScope } from '@/types';
import {
  isUniqueViolation,
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { recordTypedLines } from './listings';
import {
  adSpend,
  orderLine,
  salesOrder,
  settlementLine,
} from './database/tables';
import { assertAdmin } from './module-access';
import { findShop } from './shops';

// Manual entry (T-40, spec m2-import-entry, Q-MAN-1, Q-DUP-1, Q-LOG-1). Each call
// creates one record with its lines, inside `withBusiness`, so the record, its
// lines and its change-log entry are written in one transaction (a failed change
// log write rolls the record back). The row is marked with source `manual_entry`.
// Records are created only: an existing key is refused, never updated (Q-MAN-2).

// A refused entry, with the HTTP status the API answers.
export class ManualEntryError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Context = BusinessContext;

export type SavedEntry = {
  id: string;
  recordType: ManualEntryRecordType;
  shopId: string;
};

const ALREADY_EXISTS: Record<ManualEntryRecordType, string> = {
  order: 'This order already exists',
  ad_spend: 'This ad spend line already exists',
  settlement_line: 'This settlement line already exists',
};

// A stored key is refused (409). The unique index is the last guard against two
// requests with one key; the check before the insert gives the clear answer.
const refuseDuplicate =
  (message: string) =>
  (error: unknown): never => {
    if (isUniqueViolation(error)) throw new ManualEntryError(409, message);
    throw error;
  };

// The outcome of a hand-entered order (spec m4-sales.md, Q-OUT-4 and the T-139 design, Q3):
// a cancelled or returned order keeps the outcome the Admin chose, or is unclassified
// without one; any other order is valid. A hand-entered order has no file fields.
const manualOutcomeOf = (entry: OrderEntry) => {
  if (isEndedOrder(entry.status)) return entry.outcome ?? 'unclassified';
  return 'valid';
};

const saveOrder = async (
  context: Context,
  shopId: string,
  entry: OrderEntry,
): Promise<SavedEntry> => {
  const { tx, businessId } = context;
  const [stored] = await tx
    .select({ id: salesOrder.id })
    .from(salesOrder)
    .where(
      and(
        eq(salesOrder.businessId, businessId),
        eq(salesOrder.shopId, shopId),
        eq(salesOrder.platformOrderId, entry.platformOrderId),
      ),
    )
    .limit(1);
  if (stored) throw new ManualEntryError(409, ALREADY_EXISTS.order);

  const [order] = await tx
    .insert(salesOrder)
    .values({
      businessId,
      shopId,
      platformOrderId: entry.platformOrderId,
      orderTime: new Date(entry.orderTime),
      status: entry.status,
      buyerNote: entry.buyerNote,
      sourceCode: MANUAL_ENTRY_SOURCE_CODE,
      outcome: manualOutcomeOf(entry),
    })
    .returning({ id: salesOrder.id })
    .catch(refuseDuplicate(ALREADY_EXISTS.order));

  await tx.insert(orderLine).values(
    entry.lines.map((line, index) => ({
      businessId,
      salesOrderId: order.id,
      lineNo: index + 1,
      sku: line.sku,
      productName: line.productName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount,
      sourceCode: MANUAL_ENTRY_SOURCE_CODE,
    })),
  );

  // The typed code is the platform SKU ID here (T-65, O1): link or keep it pending.
  await recordTypedLines(
    context,
    shopId,
    entry.lines.map(line => ({
      code: line.sku,
      name: line.productName || line.sku,
      quantity: line.quantity,
    })),
  );

  await recordChange(context, {
    action: MANUAL_ENTRY_ACTION,
    recordType: 'manual_entry',
    recordId: order.id,
    after: {
      type: 'order',
      shopId,
      platformOrderId: entry.platformOrderId,
      orderTime: entry.orderTime,
      status: entry.status,
      lineCount: entry.lines.length,
    },
  });
  return { id: order.id, recordType: 'order', shopId };
};

const saveAdSpend = async (
  context: Context,
  shopId: string,
  entry: AdSpendEntry,
): Promise<SavedEntry> => {
  const { tx, businessId } = context;
  // The key is the campaign id, or the campaign name when there is no id (Q-DUP-1).
  const campaignKey = entry.campaignId ?? entry.campaignName;
  const [stored] = await tx
    .select({ id: adSpend.id })
    .from(adSpend)
    .where(
      and(
        eq(adSpend.businessId, businessId),
        eq(adSpend.shopId, shopId),
        eq(adSpend.spendDate, entry.spendDate),
        sql`coalesce(${adSpend.campaignId}, ${adSpend.campaignName}) = ${campaignKey}`,
      ),
    )
    .limit(1);
  if (stored) throw new ManualEntryError(409, ALREADY_EXISTS.ad_spend);

  const [row] = await tx
    .insert(adSpend)
    .values({
      businessId,
      shopId,
      spendDate: entry.spendDate,
      campaignId: entry.campaignId,
      campaignName: entry.campaignName,
      spend: entry.spend,
      impressions: entry.impressions,
      clicks: entry.clicks,
      attributedRevenue: entry.attributedRevenue,
      sourceCode: MANUAL_ENTRY_SOURCE_CODE,
    })
    .returning({ id: adSpend.id })
    .catch(refuseDuplicate(ALREADY_EXISTS.ad_spend));

  await recordChange(context, {
    action: MANUAL_ENTRY_ACTION,
    recordType: 'manual_entry',
    recordId: row.id,
    after: {
      type: 'ad_spend',
      shopId,
      spendDate: entry.spendDate,
      campaignName: entry.campaignName,
      spend: entry.spend,
    },
  });
  return { id: row.id, recordType: 'ad_spend', shopId };
};

const saveSettlementLine = async (
  context: Context,
  shopId: string,
  entry: SettlementLineEntry,
): Promise<SavedEntry> => {
  const { tx, businessId } = context;
  // The key is the platform order id, or the line reference for a line with no order (Q-DUP-1).
  const lineKey = entry.platformOrderId ?? entry.lineReference;
  const [stored] = await tx
    .select({ id: settlementLine.id })
    .from(settlementLine)
    .where(
      and(
        eq(settlementLine.businessId, businessId),
        eq(settlementLine.shopId, shopId),
        eq(settlementLine.settlementId, entry.settlementId),
        sql`coalesce(${settlementLine.platformOrderId}, ${settlementLine.lineReference}) = ${lineKey}`,
      ),
    )
    .limit(1);
  if (stored) throw new ManualEntryError(409, ALREADY_EXISTS.settlement_line);

  const [row] = await tx
    .insert(settlementLine)
    .values({
      businessId,
      shopId,
      settlementId: entry.settlementId,
      settledDate: entry.settledDate,
      platformOrderId: entry.platformOrderId,
      lineReference: entry.lineReference,
      grossAmount: entry.grossAmount,
      platformFee: entry.platformFee,
      transactionFee: entry.transactionFee,
      shippingFee: entry.shippingFee,
      adjustments: entry.adjustments,
      withheldTax: entry.withheldTax,
      netAmount: entry.netAmount,
      sourceCode: MANUAL_ENTRY_SOURCE_CODE,
    })
    .returning({ id: settlementLine.id })
    .catch(refuseDuplicate(ALREADY_EXISTS.settlement_line));

  await recordChange(context, {
    action: MANUAL_ENTRY_ACTION,
    recordType: 'manual_entry',
    recordId: row.id,
    after: {
      type: 'settlement_line',
      shopId,
      settlementId: entry.settlementId,
      settledDate: entry.settledDate,
      lineKey,
      netAmount: entry.netAmount,
    },
  });
  return { id: row.id, recordType: 'settlement_line', shopId };
};

// Saves one manual entry (Admin only). The shop must belong to the caller's
// Business (404 otherwise) and be active (422). Input is already validated by the
// shared schema; the server does not trust the browser's copy of it.
export const createManualEntry = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ManualEntryInput,
): Promise<SavedEntry> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const target = await findShop(context, input.shopId);
    if (target.status !== 'active')
      throw new ManualEntryError(422, 'This shop is inactive');

    switch (input.recordType) {
      case 'order':
        return saveOrder(context, input.shopId, input.entry);
      case 'ad_spend':
        return saveAdSpend(context, input.shopId, input.entry);
      case 'settlement_line':
        return saveSettlementLine(context, input.shopId, input.entry);
    }
  });

// Edits the status and outcome of a hand-entered order (Admin only). An order that came
// from a file changes only through its file (409). The outcome follows the status (spec
// m4-sales.md, Q-OUT-2 and the T-139 design, Q3 and Q6): an order that is not cancelled
// or returned is valid; a cancelled or returned order takes the outcome the Admin chose,
// keeps the one it already has if one was chosen, or is unclassified.
export type ManualOrderUpdateInput = {
  orderId: string;
  status: OrderStatus;
  outcome?: ManualOrderOutcome;
};

const isChosenOutcome = (value: string) =>
  (MANUAL_ORDER_OUTCOMES as readonly string[]).includes(value);

const outcomeAfterEdit = (
  current: string,
  input: ManualOrderUpdateInput,
): string => {
  if (!isEndedOrder(input.status)) return 'valid';
  if (input.outcome) return input.outcome;
  return isChosenOutcome(current) ? current : 'unclassified';
};

export const updateManualOrder = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ManualOrderUpdateInput,
): Promise<{ id: string; outcome: string }> =>
  withBusiness(db, scope, async context => {
    const { tx, businessId } = context;
    await assertAdmin(context);

    const [current] = await tx
      .select()
      .from(salesOrder)
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          eq(salesOrder.id, input.orderId),
        ),
      )
      .limit(1);
    if (!current) throw new ManualEntryError(404, 'This order is not found');
    if (current.sourceCode !== MANUAL_ENTRY_SOURCE_CODE)
      throw new ManualEntryError(
        409,
        'This order came from a file: its status and outcome change only through the file',
      );

    const outcome = outcomeAfterEdit(current.outcome, input);
    await tx
      .update(salesOrder)
      .set({ status: input.status, outcome, updatedAt: new Date() })
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          eq(salesOrder.id, input.orderId),
        ),
      );

    await recordChange(context, {
      action: MANUAL_ORDER_UPDATE_ACTION,
      recordType: 'manual_entry',
      recordId: input.orderId,
      before: { status: current.status, outcome: current.outcome },
      after: { status: input.status, outcome },
    });

    return { id: input.orderId, outcome };
  });
