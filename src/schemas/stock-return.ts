import { z } from 'zod';
import {
  OTHER_REASON,
  RETURN_CHOICES,
  RETURN_DAMAGE_REASONS,
} from '@/constants';

// The Admin's choice for a return waiting for receipt (T-73, spec m3-inventory Q-STK-5).
export const resolveReturnInputSchema = z
  .object({
    choice: z.enum(RETURN_CHOICES),
    reasonCode: z.enum(RETURN_DAMAGE_REASONS).optional(),
    note: z.string().trim().optional(),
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
