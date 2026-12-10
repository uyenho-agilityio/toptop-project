import 'server-only';

import { and, eq, sql } from 'drizzle-orm';
import {
  MANUAL_ENTRY_ACTION,
  MANUAL_ENTRY_SOURCE_CODE,
  type ManualEntryRecordType,
} from '@/constants';
import type {
  AdSpendEntry,
  ManualEntryInput,
  OrderEntry,
  SettlementLineEntry,
} from '@/schemas';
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
