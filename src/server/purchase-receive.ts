import 'server-only';

import { and, eq } from 'drizzle-orm';
import { APP_TIME_ZONE, PURCHASE_RECORD_RECORD_TYPE } from '@/constants';
import type { ReceiveRecordInput } from '@/schemas';
import type { BusinessScope, PurchaseRecordView } from '@/types';
import { checkSerialEntry, priceUnits } from '@/utils';
import { recordChange } from './change-log';
import { revalueOnReceipt } from './unit-cost-estimate';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import {
  product,
  purchaseRecord,
  purchaseRecordLine,
  sku,
} from './database/tables';
import { assertAdmin } from './module-access';
import { PurchaseRecordError, readRecord } from './purchase-records';
import { insertLine, receiveIntoLot, stockIn } from './stock-movements';
import { recordReceivedSerials, serialsHeldIn } from './serials';

// Receiving a purchase record (T-79, spec m3-suppliers, Q-PUR-1, Q-PUR-2, Q-ANL-1, P-VAL-3,
// P-VAL-4). Admin only. Confirming adds the stock and its value in one transaction. A
// received record is final: a mistake is fixed with an adjustment line. Stock value is kept
// on the SKU as a whole-VND figure; the average is that value over the priced quantity.

type Context = BusinessContext;

const NOT_FOUND = 'Purchase record not found';
const NOT_WAITING = 'Only a waiting record can be received';
const LINES_MISMATCH = 'Every line of the record must be given once';
const EXPIRY_REQUIRED = 'A lot item needs an expiry date';
const SERIAL_TAKEN = 'serial_taken';
const SERIALS_NOT_EXPECTED = 'serials_not_expected';

// Today's calendar day in the app's time zone (YYYY-MM-DD), the day the stock takes effect.
const todayIn = (moment: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(moment);

// The tracking mode of the product that owns an item (Q-TRK-1).
const trackingModeOf = async (context: Context, skuId: string) => {
  const [row] = await context.tx
    .select({ trackingMode: product.trackingMode })
    .from(sku)
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)))
    .limit(1);
  return row?.trackingMode ?? 'quantity';
};

// Locks the record row and refuses a record that is not waiting (R6).
const lockWaitingRecord = async (context: Context, recordId: string) => {
  const [record] = await context.tx
    .select({ status: purchaseRecord.status })
    .from(purchaseRecord)
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.id, recordId),
      ),
    )
    .for('update');
  if (!record) throw new PurchaseRecordError(404, NOT_FOUND);
  if (record.status !== 'waiting')
    throw new PurchaseRecordError(409, NOT_WAITING);
};

// Receives one line: adds its stock, its value and any unpriced units' cost.
const receiveLine = async (
  context: Context,
  line: {
    skuId: string;
    conversionFactor: number;
    unitPrice: number;
    lineId: string;
  },
  input: {
    receivedQuantity: number;
    lotCode: string | null;
    expiryDate: string | null;
    serials: string[];
  },
  receivedOn: string,
) => {
  const mode = await trackingModeOf(context, line.skuId);
  const stockQuantity = input.receivedQuantity * line.conversionFactor;
  // A serial item takes one serial per unit (T-136): the count, the repeats and the serials
  // already held in the Business are checked before anything is written.
  if (mode === 'serial' && stockQuantity > 0) {
    const entry = checkSerialEntry(input.serials, stockQuantity);
    if (!entry.ok) throw new PurchaseRecordError(400, entry.reason);
    const held = await serialsHeldIn(context, input.serials);
    if (held.length > 0) throw new PurchaseRecordError(409, SERIAL_TAKEN);
  } else if (input.serials.length > 0) {
    throw new PurchaseRecordError(400, SERIALS_NOT_EXPECTED);
  }
  const value = input.receivedQuantity * line.unitPrice;
  let lotId: string | null = null;
  if (stockQuantity > 0 && mode === 'lot') {
    if (!input.expiryDate) throw new PurchaseRecordError(400, EXPIRY_REQUIRED);
    lotId = await receiveIntoLot(
      context,
      line.skuId,
      { lotCode: input.lotCode || undefined, expiresOn: input.expiryDate },
      receivedOn,
      line.unitPrice,
    );
  }

  if (stockQuantity > 0) {
    // The first receipt revalues the units carrying an estimate (T-157).
    await revalueOnReceipt(context, {
      skuId: line.skuId,
      unitCost: line.unitPrice,
      effectiveDate: receivedOn,
    });
    const [state] = await context.tx
      .select({
        stockValue: sku.stockValue,
        unpricedQuantity: sku.unpricedQuantity,
      })
      .from(sku)
      .where(
        and(eq(sku.businessId, context.businessId), eq(sku.id, line.skuId)),
      )
      .for('update');
    // Units short of stock (negative stock) are priced at this receipt's unit cost; that cost
    // leaves the receipt value, so the ledger values still add up to the stock value (P-VAL-4).
    const onHand = await stockIn(context, line.skuId);
    const shortfall = Math.min(Math.max(0, -onHand), stockQuantity);
    const costOfShortfall =
      shortfall > 0 ? priceUnits(value, shortfall, stockQuantity) : 0;
    // Opening units with no cost take the cost of this receipt (P-VAL-3).
    const costOfUnpriced =
      state.unpricedQuantity > 0
        ? priceUnits(value, state.unpricedQuantity, stockQuantity)
        : 0;
    const valueOfEntry = value - costOfShortfall + costOfUnpriced;

    const receipt = await insertLine(context, {
      skuId: line.skuId,
      quantity: stockQuantity,
      movementType: 'receipt',
      reasonCode: null,
      note: null,
      effectiveDate: receivedOn,
      reversesMovementId: null,
      lotId,
      value: valueOfEntry,
    });
    if (mode === 'serial')
      await recordReceivedSerials(context, {
        skuId: line.skuId,
        receivedMovementId: receipt.id,
        receivedOn,
        serials: input.serials,
      });
    await context.tx
      .update(sku)
      .set({
        stockValue: state.stockValue + valueOfEntry,
        unpricedQuantity: 0,
      })
      .where(
        and(eq(sku.businessId, context.businessId), eq(sku.id, line.skuId)),
      );
  }

  await context.tx
    .update(purchaseRecordLine)
    .set({ receivedQuantity: input.receivedQuantity })
    .where(
      and(
        eq(purchaseRecordLine.businessId, context.businessId),
        eq(purchaseRecordLine.id, line.lineId),
      ),
    );
};

const receiveRecordIn = async (
  context: Context,
  recordId: string,
  input: ReceiveRecordInput,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  await lockWaitingRecord(context, recordId);

  const lines = await context.tx
    .select({
      lineId: purchaseRecordLine.id,
      skuId: purchaseRecordLine.skuId,
      conversionFactor: purchaseRecordLine.conversionFactor,
      unitPrice: purchaseRecordLine.unitPrice,
    })
    .from(purchaseRecordLine)
    .where(
      and(
        eq(purchaseRecordLine.businessId, context.businessId),
        eq(purchaseRecordLine.recordId, recordId),
      ),
    )
    .orderBy(purchaseRecordLine.lineNo);

  const given = new Map(input.lines.map(line => [line.lineId, line]));
  const everyLineGivenOnce =
    given.size === input.lines.length &&
    given.size === lines.length &&
    lines.every(line => given.has(line.lineId));
  if (!everyLineGivenOnce) throw new PurchaseRecordError(400, LINES_MISMATCH);

  const receivedOn = todayIn(new Date());
  for (const line of lines) {
    const lineInput = given.get(line.lineId);
    if (!lineInput) throw new PurchaseRecordError(400, LINES_MISMATCH);
    await receiveLine(context, line, lineInput, receivedOn);
  }

  await context.tx
    .update(purchaseRecord)
    .set({ status: 'received' })
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.id, recordId),
      ),
    );

  await recordChange(context, {
    action: 'purchase_record.received',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId,
    before: { status: 'waiting' },
    after: { status: 'received' },
  });
  return readRecord(context, recordId);
};

// Receives a waiting purchase record (T-79, Admin only).
export const receiveRecord = (
  db: TenantDatabase,
  scope: BusinessScope,
  recordId: string,
  input: ReceiveRecordInput,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context => receiveRecordIn(context, recordId, input));
