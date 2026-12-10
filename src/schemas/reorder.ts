import { z } from 'zod';
import { REORDER_WINDOW_DAYS } from '@/constants';

// The reorder point window the Admin picks (T-69, spec m3-inventory Q-ROP-1). The same
// rule runs in the screen and on the server.
export const reorderWindowInputSchema = z.object({
  windowDays: z
    .number()
    .refine(days => (REORDER_WINDOW_DAYS as readonly number[]).includes(days), {
      message: 'The window must be 7, 14, 30, 60 or 90 days.',
    }),
});

export type ReorderWindowInput = z.infer<typeof reorderWindowInputSchema>;
