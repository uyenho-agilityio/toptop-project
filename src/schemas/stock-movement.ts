import { z } from 'zod';
import {
  MANUAL_MOVEMENT_TYPES,
  OTHER_REASON,
  STOCK_MOVEMENT_REASONS,
} from '@/constants';
import { lotDetailsSchema } from './lot';

// A movement the Admin enters by hand (T-72, spec m3-inventory). A count's quantity is the
// counted figure (zero or more); every other type's quantity is a non-zero whole number,
// signed by the caller (receipt +, damage and other issue -, adjustment either sign).
const localToday = (now: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const isOnOrBeforeToday = (date: string) => date <= localToday(new Date());

export const manualMovementInputSchema = z
  .object({
    skuId: z.string().min(1),
    movementType: z.enum(MANUAL_MOVEMENT_TYPES),
    quantity: z.number().int(),
    reasonCode: z.enum(STOCK_MOVEMENT_REASONS).optional(),
    note: z.string().trim().optional(),
    // The lot a receipt goes into, for a product tracked by lot (T-67).
    lot: lotDetailsSchema.optional(),
    // The lot a count or adjustment of a lot-tracked product changes (T-68, design C4).
    lotId: z.uuid().optional(),
    // The unit cost of a receipt, in whole VND (T-27). Every manual receipt needs it.
    unitCost: z.number().int().min(0).optional(),
    effectiveDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isOnOrBeforeToday, {
        message: 'The date cannot be in the future.',
      }),
  })
  .superRefine((input, context) => {
    if (input.movementType === 'count') {
      if (input.quantity < 0)
        context.addIssue({
          code: 'custom',
          path: ['quantity'],
          message: 'A count cannot be negative.',
        });
      return;
    }
    if (input.movementType === 'receipt' && input.unitCost === undefined)
      context.addIssue({
        code: 'custom',
        path: ['unitCost'],
        message: 'Enter the unit cost.',
      });
    if (input.lot && input.movementType !== 'receipt')
      context.addIssue({
        code: 'custom',
        path: ['lot'],
        message: 'Only a receipt goes into a lot.',
      });
    if (input.quantity === 0)
      context.addIssue({
        code: 'custom',
        path: ['quantity'],
        message: 'The quantity cannot be zero.',
      });
    if (!input.reasonCode)
      context.addIssue({
        code: 'custom',
        path: ['reasonCode'],
        message: 'Choose a reason.',
      });
    if (input.reasonCode === OTHER_REASON && !input.note)
      context.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Add a note for "Other".',
      });
  });

export type ManualMovementInput = z.infer<typeof manualMovementInputSchema>;

// The reason for a reversal (T-72, Q-STK-2): a reason from the list, and a note for "Other".
export const reverseMovementInputSchema = z
  .object({
    reasonCode: z.enum(STOCK_MOVEMENT_REASONS),
    note: z.string().trim().optional(),
  })
  .superRefine((input, context) => {
    if (input.reasonCode === OTHER_REASON && !input.note)
      context.addIssue({
        code: 'custom',
        path: ['note'],
        message: 'Add a note for "Other".',
      });
  });

export type ReverseMovementInput = z.infer<typeof reverseMovementInputSchema>;
