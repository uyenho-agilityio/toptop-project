import 'server-only';

import { and, eq, inArray } from 'drizzle-orm';
import { APP_TIME_ZONE } from '@/constants';
import type { BusinessScope } from '@/types';
import { calculatePayables, type PayablesSummary } from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import {
  purchasePayment,
  purchaseRecord,
  purchaseRecordLine,
} from './database/tables';
import { canOpenModule, ModuleAccessError } from './module-access';

// Payables and payments due (T-80, spec m3-suppliers, Q-PAY-3, Q-PERM-2). Only received records
// count. Reads run inside `withBusiness`, so another Business's records never appear. The
// figures need the `supplier` permission; a User without it is refused (Q-PERM-3).
// `readPayables` is also the entry point for the M4 "Cash available" card.

const NO_ACCESS = 'No access to the suppliers';

// The calendar day (YYYY-MM-DD) of a moment, in the app's time zone (Asia/Ho_Chi_Minh).
const dayInZone = (moment: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(moment);

export const readPayables = (
  db: TenantDatabase,
  scope: BusinessScope,
  now: Date = new Date(),
): Promise<PayablesSummary> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'supplier')))
      throw new ModuleAccessError(403, NO_ACCESS);

    const records = await context.tx
      .select({
        id: purchaseRecord.id,
        total: purchaseRecord.total,
        depositAmount: purchaseRecord.depositAmount,
        dueDate: purchaseRecord.dueDate,
      })
      .from(purchaseRecord)
      .where(
        and(
          eq(purchaseRecord.businessId, context.businessId),
          eq(purchaseRecord.status, 'received'),
        ),
      );
    const recordIds = records.map(record => record.id);

    const payments =
      recordIds.length === 0
        ? []
        : await context.tx
            .select({
              recordId: purchasePayment.recordId,
              amount: purchasePayment.amount,
              cancelledAt: purchasePayment.cancelledAt,
            })
            .from(purchasePayment)
            .where(
              and(
                eq(purchasePayment.businessId, context.businessId),
                inArray(purchasePayment.recordId, recordIds),
              ),
            );

    // A received record is billed at the quantity that arrived (the same rule as the record
    // view), not at the ordered total.
    const lines =
      recordIds.length === 0
        ? []
        : await context.tx
            .select({
              recordId: purchaseRecordLine.recordId,
              unitPrice: purchaseRecordLine.unitPrice,
              receivedQuantity: purchaseRecordLine.receivedQuantity,
            })
            .from(purchaseRecordLine)
            .where(
              and(
                eq(purchaseRecordLine.businessId, context.businessId),
                inArray(purchaseRecordLine.recordId, recordIds),
              ),
            );

    return calculatePayables(
      records.map(record => ({
        status: 'received',
        total: lines
          .filter(line => line.recordId === record.id)
          .reduce(
            (sum, line) => sum + (line.receivedQuantity ?? 0) * line.unitPrice,
            0,
          ),
        depositAmount: record.depositAmount,
        dueDate: record.dueDate,
        payments: payments
          .filter(payment => payment.recordId === record.id)
          .map(payment => ({
            amount: payment.amount,
            cancelledAt:
              payment.cancelledAt === null
                ? null
                : payment.cancelledAt.toISOString(),
          })),
      })),
      dayInZone(now),
    );
  });
