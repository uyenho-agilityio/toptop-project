import {
  TIKTOK_CANCEL_BY_TEXT,
  TIKTOK_CANCEL_TYPE_TEXT,
  TIKTOK_COD_PAYMENT_TEXT,
  TIKTOK_SYSTEM_BUYER_REASON_TEXT,
  type OrderOutcome,
  type PaymentMethod,
} from '@/constants';

// The outcome of an order, by the first rule that matches (spec m4-sales.md,
// "Classification rules", Q-OUT-2 and Q-OUT-3). Every input is the wording of the file,
// so the same function serves the import and the migration tests. A blank cell counts
// as empty (the real export fills some blank cells with a tab).

export type OutcomeInput = {
  /** The order status as stored (`cancelled`, `completed`, ...). */
  status: string;
  /** `Cancelation/Return Type` of the file. */
  cancelReturnType: string;
  /** `Cancel By` of the file. */
  cancelBy: string;
  /** `Cancel Reason` of the file. */
  cancelReason: string;
  /** `Shipped Time` of the file; blank when the order never left the seller. */
  shippedTime: string;
};

import { isEndedOrder, isReturnedOrder } from './metrics';

const cleanText = (value: string) => value.trim();

export const classifyOrderOutcome = (order: OutcomeInput): OrderOutcome => {
  const cancelType = TIKTOK_CANCEL_TYPE_TEXT[cleanText(order.cancelReturnType)];
  if (cancelType === 'return') return 'return_refund';
  if (!isEndedOrder(order.status)) return 'valid';
  if (isReturnedOrder(order.status)) return 'unclassified';
  if (cleanText(order.shippedTime) !== '') return 'failed_delivery';
  if (cancelType !== 'cancel') return 'unclassified';

  const cancelBy = TIKTOK_CANCEL_BY_TEXT[cleanText(order.cancelBy)];
  switch (cancelBy) {
    case 'buyer':
      return 'buyer_cancel';
    case 'seller':
      return 'seller_cancel';
    case 'system':
      return TIKTOK_SYSTEM_BUYER_REASON_TEXT.includes(
        cleanText(order.cancelReason),
      )
        ? 'buyer_cancel'
        : 'unclassified';
    default:
      return 'unclassified';
  }
};

// COD is the cash-on-delivery wording; any other non-empty wording is Prepaid; an empty
// one is Unknown (spec Q-OUT-6).
export const classifyPaymentMethod = (value: string): PaymentMethod => {
  const text = cleanText(value);
  if (text === '') return 'unknown';
  return text === TIKTOK_COD_PAYMENT_TEXT ? 'cod' : 'prepaid';
};
