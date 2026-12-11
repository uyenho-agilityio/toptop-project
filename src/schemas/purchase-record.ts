import { z } from 'zod';
import {
  PURCHASE_QUANTITY_MAX,
  PURCHASE_UNIT_KINDS,
  PURCHASE_UNIT_PRICE_MAX,
} from '@/constants';

// Validation of a purchase record (T-77, spec m3-suppliers). The same rules run in the
// form and on the server. Totals are whole VND.

// One line: an item, a whole quantity, a unit and a whole-VND unit price.
export const purchaseRecordLineSchema = z.strictObject({
  skuId: z.uuid(),
  quantity: z.number().int().min(1).max(PURCHASE_QUANTITY_MAX),
  unitKind: z.enum(PURCHASE_UNIT_KINDS),
  unitPrice: z.number().int().min(0).max(PURCHASE_UNIT_PRICE_MAX),
});

const lineTotal = (line: { quantity: number; unitPrice: number }) =>
  line.quantity * line.unitPrice;

// A new record: a supplier, an order date (YYYY-MM-DD), an optional due date, a deposit
// (0 when none) and at least one line. The deposit cannot exceed the total, and the due
// date cannot be before the order date.
export const createPurchaseRecordInputSchema = z
  .strictObject({
    supplierId: z.uuid(),
    orderDate: z.iso.date(),
    dueDate: z.union([z.iso.date(), z.null()]).default(null),
    depositAmount: z.number().int().min(0).default(0),
    lines: z.array(purchaseRecordLineSchema).min(1),
  })
  .superRefine((input, context) => {
    const total = input.lines.reduce((sum, line) => sum + lineTotal(line), 0);
    if (input.depositAmount > total)
      context.addIssue({
        code: 'custom',
        path: ['depositAmount'],
        message: 'The deposit cannot be more than the total',
      });
    if (input.dueDate !== null && input.dueDate < input.orderDate)
      context.addIssue({
        code: 'custom',
        path: ['dueDate'],
        message: 'The due date cannot be before the order date',
      });
  });

export type CreatePurchaseRecordInput = z.infer<
  typeof createPurchaseRecordInputSchema
>;
