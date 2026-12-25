import type {
  ImportLineFields,
  IncomingLine,
  IncomingOrder,
  OrderOutcomeFields,
} from '@/types';
import { storedValuesOf } from './import-buyer';
import { lineKeyOf } from './import-duplicates';
import { parseVietnamTimeText } from './entry-date';
import { mapOrderStatus, type OrderFileRow } from './import-orders';
import { parseQuantity } from './quantity';
import { parseVnd } from './vnd';
import { classifyOrderOutcome, classifyPaymentMethod } from './order-outcome';

// Turns the checked rows of an orders file into incoming orders (spec Q-IMP-3, Q-DUP-2).
// Only rows that passed `checkOrderRows` reach this: the `?? 0` and `?? ''` fallbacks
// below never hide a bad value a user could have fixed.

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

// A blank discount counts as 0; a filled one is a checked amount.
const amountOf = (text: string) => (text === '' ? 0 : (parseVnd(text) ?? 0));

const fieldsOf = (values: Record<string, string>): ImportLineFields => ({
  productName: textOf(values, 'Product Name') || null,
  quantity: parseQuantity(textOf(values, 'Quantity')) ?? 0,
  unitPrice: parseVnd(textOf(values, 'SKU Unit Original Price')) ?? 0,
  discount:
    amountOf(textOf(values, 'SKU Platform Discount')) +
    amountOf(textOf(values, 'SKU Seller Discount')),
});

const lineOf = (row: OrderFileRow): IncomingLine => {
  const { values } = row;
  const sku = textOf(values, 'SKU ID');
  const variation = textOf(values, 'Variation');
  return {
    row: row.row,
    key: lineKeyOf(textOf(values, 'Order ID'), sku, variation),
    sku,
    variation: variation || null,
    fields: fieldsOf(values),
    raw: storedValuesOf(values),
  };
};

// The header comes from the first row of the order. Open: a later row of the same
// order with another status or created time is not refused yet; it is not checked.
const headerOf = (values: Record<string, string>) => {
  const time = parseVietnamTimeText(textOf(values, 'Created Time'));
  return {
    status: mapOrderStatus(textOf(values, 'Order Status')) ?? '',
    orderTime: time === null ? '' : new Date(time).toISOString(),
  };
};

const cellOf = (values: Record<string, string>, column: string) => {
  const text = textOf(values, column);
  return text === '' ? null : text;
};

// The outcome fields of an order, from the first row of the order (spec Q-OUT-1, Q-OUT-3,
// Q-OUT-6). Blank cells count as empty.
const outcomeOf = (values: Record<string, string>): OrderOutcomeFields => {
  const status = headerOf(values).status;
  const cancelReturnType = textOf(values, 'Cancelation/Return Type');
  const cancelledBy = textOf(values, 'Cancel By');
  const cancelReason = textOf(values, 'Cancel Reason');
  const shippedTime = textOf(values, 'Shipped Time');
  return {
    substatus: cellOf(values, 'Order Substatus'),
    cancelReturnType: cellOf(values, 'Cancelation/Return Type'),
    cancelledBy: cellOf(values, 'Cancel By'),
    cancelReason: cellOf(values, 'Cancel Reason'),
    recipientProvince: cellOf(values, 'Province'),
    paymentMethod: classifyPaymentMethod(textOf(values, 'Payment Method')),
    outcome: classifyOrderOutcome({
      status,
      cancelReturnType,
      cancelBy: cancelledBy,
      cancelReason,
      shippedTime,
    }),
  };
};

export const incomingOrdersOf = (
  rows: readonly OrderFileRow[],
): IncomingOrder[] => {
  const byOrder = new Map<string, IncomingOrder>();
  for (const row of rows) {
    const platformOrderId = textOf(row.values, 'Order ID');
    const line = lineOf(row);
    const existing = byOrder.get(platformOrderId);
    if (existing) existing.lines.push(line);
    else
      byOrder.set(platformOrderId, {
        platformOrderId,
        header: headerOf(row.values),
        outcome: outcomeOf(row.values),
        creatorHandle: cellOf(row.values, 'Creator Handle'),
        orderChannel: cellOf(row.values, 'Order Channel'),
        buyerUsername: cellOf(row.values, 'Buyer Username'),
        lines: [line],
      });
  }
  return [...byOrder.values()];
};
