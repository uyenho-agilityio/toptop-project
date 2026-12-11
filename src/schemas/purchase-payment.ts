import { z } from 'zod';
import {
  CANCEL_REASON_MAX,
  PAYMENT_NOTE_MAX,
  PAYMENT_SOURCES,
  PURCHASE_UNIT_PRICE_MAX,
} from '@/constants';

// Validation of a payment and of its cancellation (T-78, spec m3-suppliers, Q-PAY-2). The
// same rules run in the form and on the server. Amounts are whole VND. The "not in the
// future" and "not more than the amount owed" rules need the record and the clock, so the
// server checks them.

// A new payment: a whole amount above 0, the payment date, a source from the list and an
// optional note.
export const recordPaymentInputSchema = z.strictObject({
  amount: z.number().int().min(1).max(PURCHASE_UNIT_PRICE_MAX),
  paidOn: z.iso.date(),
  source: z.enum(PAYMENT_SOURCES),
  note: z
    .union([z.string().trim().max(PAYMENT_NOTE_MAX), z.null()])
    .default(null),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentInputSchema>;

// Cancelling a wrong payment: a reason is required (Q-PAY-2).
export const cancelPaymentInputSchema = z.strictObject({
  reason: z.string().trim().min(1).max(CANCEL_REASON_MAX),
});

export type CancelPaymentInput = z.infer<typeof cancelPaymentInputSchema>;
