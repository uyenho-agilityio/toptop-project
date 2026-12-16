// Order outcomes of cancelled and returned orders (spec m4-sales.md, Q-OUT-2 and Q-OUT-3).
// `valid` is an order that was not cancelled or returned; `unclassified` is an order
// whose outcome cannot be placed, shown on its own and never guessed.
export const ORDER_OUTCOMES = [
  'buyer_cancel',
  'seller_cancel',
  'failed_delivery',
  'return_refund',
  'valid',
  'unclassified',
] as const;

export type OrderOutcome = (typeof ORDER_OUTCOMES)[number];

// The wordings of the TikTok Shop orders file, as the real exports show them
// (checked on the 2026-12 file, counts only). A wording not listed here is not
// guessed: its order is Unclassified.
export const TIKTOK_CANCEL_TYPE_TEXT: Readonly<
  Record<string, 'cancel' | 'return'>
> = {
  Cancel: 'cancel',
  'Return/Refund': 'return',
};

export const TIKTOK_CANCEL_BY_TEXT: Readonly<
  Record<string, 'buyer' | 'seller' | 'system'>
> = {
  User: 'buyer',
  Seller: 'seller',
  System: 'system',
};

// Reasons of a cancel by the system that the rules place (rule 5, spec m4-sales.md).
// Only the reason seen in the real file is listed; any other system reason is Unclassified.
export const TIKTOK_SYSTEM_BUYER_REASON_TEXT: readonly string[] = [
  'Khách hàng trễ hạn thanh toán',
];

export const TIKTOK_COD_PAYMENT_TEXT = 'Thanh toán khi giao hàng';

export const PAYMENT_METHODS = ['cod', 'prepaid', 'unknown'] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type ManualOrderOutcome = (typeof MANUAL_ORDER_OUTCOMES)[number];

// The outcomes an Admin can choose by hand for a cancelled or returned order (spec
// m4-sales.md, Q3 of the T-139 design). `valid` and `unclassified` are never chosen.
export const MANUAL_ORDER_OUTCOMES = [
  'buyer_cancel',
  'seller_cancel',
  'failed_delivery',
  'return_refund',
] as const;
