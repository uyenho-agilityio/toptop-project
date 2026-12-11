// Payments on a purchase record (T-78, spec m3-suppliers, Q-PAY-1, Q-PAY-2). A payment is
// recorded, never moved: the app keeps the record only. A wrong payment is cancelled, never
// deleted.

// Where the money came from, chosen from a fixed list (design Q1).
export const PAYMENT_SOURCES = [
  'cash',
  'bank_transfer',
  'e_wallet',
  'other',
] as const;
export type PaymentSource = (typeof PAYMENT_SOURCES)[number];

// The payment status, calculated from the amount still owed (Q-PAY-1).
export const PAYMENT_STATUSES = [
  'not_paid',
  'partly_paid',
  'paid_in_full',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

// Lengths of the free-text fields (design Q10, Q11).
export const PAYMENT_NOTE_MAX = 500;
export const CANCEL_REASON_MAX = 500;
