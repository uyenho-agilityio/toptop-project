import type { PaymentStatus } from '@/constants';

// Payment status of a purchase record (T-78, spec m3-suppliers, Q-PAY-1). Calculated, never
// stored. The deposit counts as paid (design Q2). A cancelled payment counts for nothing.

export type PaymentStatusInput = {
  total: number;
  depositAmount: number;
  payments: { amount: number; cancelledAt: string | null }[];
};

// The amount still owed: the total less the deposit and the payments not cancelled. Never
// below 0.
export const amountOwed = (record: PaymentStatusInput): number => {
  const paid = record.payments
    .filter(payment => payment.cancelledAt === null)
    .reduce((sum, payment) => sum + payment.amount, record.depositAmount);
  return Math.max(record.total - paid, 0);
};

// Not paid when nothing is paid, Paid in full when nothing is owed, otherwise Partly paid.
export const paymentStatus = (record: PaymentStatusInput): PaymentStatus => {
  const owed = amountOwed(record);
  if (owed === 0) return 'paid_in_full';
  if (owed === record.total) return 'not_paid';
  return 'partly_paid';
};
