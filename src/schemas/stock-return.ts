import { z } from 'zod';
import {
  OTHER_REASON,
  RETURN_CHOICES,
  RETURN_DAMAGE_REASONS,
  SERIAL_MAX_LENGTH,
  SERIAL_RANGE_MAX,
} from '@/constants';

// The Admin's choice for a return waiting for receipt (T-73, spec m3-inventory Q-STK-5).
export const resolveReturnInputSchema = z
  .object({
    choice: z.enum(RETURN_CHOICES),
    reasonCode: z.enum(RETURN_DAMAGE_REASONS).optional(),
    note: z.string().trim().optional(),
    // The exact serials returned, one per unit, for a serial item (T-136); empty otherwise.
    serials: z
      .array(z.string().trim().min(1).max(SERIAL_MAX_LENGTH))
      .max(SERIAL_RANGE_MAX)
      .default([]),
  })
  .superRefine((input, context) => {
    if (input.choice !== 'damaged') return;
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

export type ResolveReturnInput = z.input<typeof resolveReturnInputSchema>;
