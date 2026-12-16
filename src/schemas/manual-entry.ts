import { z } from 'zod';
import {
  ENTRY_ERRORS,
  ENTRY_ID_MAX_LENGTH,
  ENTRY_MAX_LINES,
  ENTRY_NOTE_MAX_LENGTH,
  ENTRY_TEXT_MAX_LENGTH,
  FUTURE_TIME_LIMIT_MS,
  MANUAL_ORDER_OUTCOMES,
  ORDER_STATUSES,
} from '@/constants';
import { isEndedOrder, parseVietnamTimeText } from '@/utils';
import {
  NON_NEGATIVE,
  dayText,
  optionalCount,
  optionalText,
  optionalVnd,
  requiredCount,
  requiredText,
  requiredVnd,
  POSITIVE,
} from './entry-fields';

// The rows of a manual entry (T-40) and of a file import (T-37). Input is the
// text the form or the file sends ("1.234.567", "2/12/2026"); output is the typed
// value. The server runs the same schemas, so a value valid in the form is valid
// in the API. Failures carry a stable code (ENTRY_ERRORS), translated by the UI.

const E = ENTRY_ERRORS;

// An order time in Vietnam time, output as an ISO text with the offset. It may
// not be more than one day ahead of now.
const orderTimeText = () =>
  z
    .string()
    .trim()
    .transform((text, ctx) => {
      if (text === '') {
        ctx.addIssue({ code: 'custom', message: E.required });
        return z.NEVER;
      }
      const time = parseVietnamTimeText(text);
      if (time === null) {
        ctx.addIssue({ code: 'custom', message: E.invalidTime });
        return z.NEVER;
      }
      if (Date.parse(time) > Date.now() + FUTURE_TIME_LIMIT_MS) {
        ctx.addIssue({ code: 'custom', message: E.futureTime });
        return z.NEVER;
      }
      return time;
    });

// One line of an order: a SKU, a quantity and a unit price, with an optional
// name and discount. The discount may not be more than the line's value (Q-ENG-4).
export const orderLineSchema = z
  .object({
    sku: requiredText(ENTRY_ID_MAX_LENGTH),
    productName: optionalText(ENTRY_TEXT_MAX_LENGTH),
    quantity: requiredCount(POSITIVE),
    unitPrice: requiredVnd(NON_NEGATIVE),
    discount: optionalVnd(NON_NEGATIVE).transform(value => value ?? 0),
  })
  .superRefine((line, ctx) => {
    if (line.discount > line.quantity * line.unitPrice)
      ctx.addIssue({
        code: 'custom',
        message: E.discountTooHigh,
        path: ['discount'],
      });
  });

// An order with its lines (Q-MAN-1). At least one line; the lines are its rows.
// The outcome is chosen only for a cancelled or returned order (spec m4-sales.md, Q3 of
// the T-139 design); other orders take their outcome from the status.
export const orderEntrySchema = z
  .object({
    platformOrderId: requiredText(ENTRY_ID_MAX_LENGTH),
    orderTime: orderTimeText(),
    status: z.enum(ORDER_STATUSES, { error: E.invalidStatus }),
    outcome: z
      .enum(MANUAL_ORDER_OUTCOMES, { error: E.invalidOutcome })
      .optional(),
    buyerNote: optionalText(ENTRY_NOTE_MAX_LENGTH),
    lines: z
      .array(orderLineSchema, { error: E.lineRequired })
      .min(1, { error: E.lineRequired })
      .max(ENTRY_MAX_LINES, { error: E.tooLong }),
  })
  .superRefine((entry, ctx) => {
    if (entry.outcome !== undefined && !isEndedOrder(entry.status))
      ctx.addIssue({
        code: 'custom',
        path: ['outcome'],
        message: E.invalidOutcome,
      });
  });

// An Admin's edit of a hand-entered order: its status and, for a cancelled or returned
// order, the outcome chosen (spec m4-sales.md, Q-OUT-2; the T-139 design, Q3).
export const manualOrderUpdateSchema = z
  .object({
    status: z.enum(ORDER_STATUSES, { error: E.invalidStatus }),
    outcome: z
      .enum(MANUAL_ORDER_OUTCOMES, { error: E.invalidOutcome })
      .optional(),
  })
  .superRefine((entry, ctx) => {
    if (entry.outcome !== undefined && !isEndedOrder(entry.status))
      ctx.addIssue({
        code: 'custom',
        path: ['outcome'],
        message: E.invalidOutcome,
      });
  });

// One day of spend on one campaign (Q-MAN-1, Q-DUP-1).
export const adSpendEntrySchema = z.object({
  spendDate: dayText(),
  campaignId: optionalText(ENTRY_ID_MAX_LENGTH),
  campaignName: requiredText(ENTRY_TEXT_MAX_LENGTH),
  spend: requiredVnd(NON_NEGATIVE),
  impressions: optionalCount(NON_NEGATIVE),
  clicks: optionalCount(NON_NEGATIVE),
  attributedRevenue: optionalVnd(NON_NEGATIVE),
});

// One settlement line: an order's payout or a line with no order (Q-MAN-1). It
// needs a platform order id or a line reference. Fees are signed, as reported.
export const settlementLineEntrySchema = z
  .object({
    settlementId: requiredText(ENTRY_ID_MAX_LENGTH),
    settledDate: dayText(),
    platformOrderId: optionalText(ENTRY_ID_MAX_LENGTH),
    lineReference: optionalText(ENTRY_ID_MAX_LENGTH),
    grossAmount: optionalVnd(),
    platformFee: optionalVnd(),
    transactionFee: optionalVnd(),
    shippingFee: optionalVnd(),
    adjustments: optionalVnd(),
    withheldTax: optionalVnd(),
    netAmount: requiredVnd(),
  })
  .superRefine((line, ctx) => {
    if (line.platformOrderId === null && line.lineReference === null)
      ctx.addIssue({
        code: 'custom',
        message: E.orderOrLineRequired,
        path: ['lineReference'],
      });
  });

// A manual entry as the API receives it: one record type, a shop, and the entry.
// Keys the schema does not name are dropped (spec Security baseline).
export const manualEntryInputSchema = z.discriminatedUnion('recordType', [
  z.object({
    recordType: z.literal('order'),
    shopId: z.uuid(),
    entry: orderEntrySchema,
  }),
  z.object({
    recordType: z.literal('ad_spend'),
    shopId: z.uuid(),
    entry: adSpendEntrySchema,
  }),
  z.object({
    recordType: z.literal('settlement_line'),
    shopId: z.uuid(),
    entry: settlementLineEntrySchema,
  }),
]);

export type OrderLineEntry = z.output<typeof orderLineSchema>;
export type OrderEntry = z.output<typeof orderEntrySchema>;
export type AdSpendEntry = z.output<typeof adSpendEntrySchema>;
export type SettlementLineEntry = z.output<typeof settlementLineEntrySchema>;
export type ManualEntryInput = z.output<typeof manualEntryInputSchema>;
export type ManualEntryInputText = z.input<typeof manualEntryInputSchema>;
