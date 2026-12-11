import 'server-only';

import { and, eq, isNull } from 'drizzle-orm';
import { APP_TIME_ZONE, PURCHASE_RECORD_RECORD_TYPE } from '@/constants';
import type { CancelPaymentInput, RecordPaymentInput } from '@/schemas';
import type { BusinessScope, PurchaseRecordView } from '@/types';
import { recordChange } from './change-log';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { purchasePayment, purchaseRecord } from './database/tables';
import { assertAdmin } from './module-access';
import { PurchaseRecordError, readRecord } from './purchase-records';

// Payments on a purchase record (T-78, spec m3-suppliers, Q-PAY-1, Q-PAY-2, Q-PERM-2). Every
// function runs inside `withBusiness`. Writes need the Admin role. A payment is recorded
// and cancelled, never deleted. The app records payments only; it moves no money.

type Context = BusinessContext;

const NOT_FOUND = 'Purchase record not found';
const PAYMENT_NOT_FOUND = 'Payment not found';
const NOT_OPEN = 'Payments can only change on a record that is not cancelled';
const FUTURE_DATE = 'The payment date cannot be in the future';
const OVER_OWED = 'The amount is more than the amount still owed';
const ALREADY_CANCELLED = 'The payment is already cancelled';

// Today's calendar day in the app's time zone (YYYY-MM-DD), so the future check is right
// for Vietnam and not for the server's UTC day (design C4).
const todayIn = (moment: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(moment);

// Locks the record row until the transaction ends, so two payments cannot both pass the
// amount-owed check (C3). Refuses a record that is not waiting (C5).
const lockWaitingRecord = async (context: Context, recordId: string) => {
  const [record] = await context.tx
    .select({
      status: purchaseRecord.status,
      total: purchaseRecord.total,
      depositAmount: purchaseRecord.depositAmount,
    })
    .from(purchaseRecord)
    .where(
      and(
        eq(purchaseRecord.businessId, context.businessId),
        eq(purchaseRecord.id, recordId),
      ),
    )
    .for('update');
  if (!record) throw new PurchaseRecordError(404, NOT_FOUND);
  // Waiting and received records take payments (T-79, D2); a cancelled one does not.
  if (record.status !== 'waiting' && record.status !== 'received')
    throw new PurchaseRecordError(409, NOT_OPEN);
  return record;
};

// The sum of the payments of a record that are not cancelled. Summed in code, so a large
// total cannot overflow a SQL int.
const activePaidOf = async (context: Context, recordId: string) => {
  const rows = await context.tx
    .select({
      amount: purchasePayment.amount,
      cancelledAt: purchasePayment.cancelledAt,
    })
    .from(purchasePayment)
    .where(
      and(
        eq(purchasePayment.businessId, context.businessId),
        eq(purchasePayment.recordId, recordId),
      ),
    );
  return rows
    .filter(row => row.cancelledAt === null)
    .reduce((sum, row) => sum + row.amount, 0);
};

// Records a payment within the amount still owed (Admin only, Q-PAY-2).
const recordPaymentIn = async (
  context: Context,
  recordId: string,
  input: RecordPaymentInput,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  const record = await lockWaitingRecord(context, recordId);
  if (input.paidOn > todayIn(new Date()))
    throw new PurchaseRecordError(400, FUTURE_DATE);

  // The deposit counts as paid (design Q2).
  const paid = record.depositAmount + (await activePaidOf(context, recordId));
  if (input.amount > record.total - paid)
    throw new PurchaseRecordError(409, OVER_OWED);

  const [saved] = await context.tx
    .insert(purchasePayment)
    .values({
      businessId: context.businessId,
      recordId,
      amount: input.amount,
      paidOn: input.paidOn,
      source: input.source,
      note: input.note,
    })
    .returning({ id: purchasePayment.id });

  await recordChange(context, {
    action: 'purchase_payment.recorded',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId,
    after: {
      paymentId: saved.id,
      amount: input.amount,
      paidOn: input.paidOn,
      source: input.source,
    },
  });
  return readRecord(context, recordId);
};

// Cancels a wrong payment with a reason. The payment is kept (Admin only, Q-PAY-2).
const cancelPaymentIn = async (
  context: Context,
  recordId: string,
  paymentId: string,
  input: CancelPaymentInput,
): Promise<PurchaseRecordView> => {
  await assertAdmin(context);
  await lockWaitingRecord(context, recordId);

  const [payment] = await context.tx
    .select({ cancelledAt: purchasePayment.cancelledAt })
    .from(purchasePayment)
    .where(
      and(
        eq(purchasePayment.businessId, context.businessId),
        eq(purchasePayment.recordId, recordId),
        eq(purchasePayment.id, paymentId),
      ),
    )
    .limit(1);
  if (!payment) throw new PurchaseRecordError(404, PAYMENT_NOT_FOUND);
  if (payment.cancelledAt !== null)
    throw new PurchaseRecordError(409, ALREADY_CANCELLED);

  await context.tx
    .update(purchasePayment)
    .set({ cancelledAt: new Date(), cancelReason: input.reason })
    .where(
      and(
        eq(purchasePayment.businessId, context.businessId),
        eq(purchasePayment.recordId, recordId),
        eq(purchasePayment.id, paymentId),
        isNull(purchasePayment.cancelledAt),
      ),
    );

  await recordChange(context, {
    action: 'purchase_payment.cancelled',
    recordType: PURCHASE_RECORD_RECORD_TYPE,
    recordId,
    before: { cancelled: false },
    after: { paymentId, cancelled: true, reason: input.reason },
  });
  return readRecord(context, recordId);
};

// Records a payment on a waiting purchase record (T-78).
export const recordPayment = (
  db: TenantDatabase,
  scope: BusinessScope,
  recordId: string,
  input: RecordPaymentInput,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context => recordPaymentIn(context, recordId, input));

// Cancels a payment of a waiting purchase record with a reason (T-78).
export const cancelPayment = (
  db: TenantDatabase,
  scope: BusinessScope,
  recordId: string,
  paymentId: string,
  input: CancelPaymentInput,
): Promise<PurchaseRecordView> =>
  withBusiness(db, scope, context =>
    cancelPaymentIn(context, recordId, paymentId, input),
  );
