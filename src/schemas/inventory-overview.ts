import { z } from 'zod';

// The bulk entry of opening stock for items never counted (T-74, Q-STK-7). Each line is one
// item and its counted figure; a count is a whole number of 0 or more.
export const BULK_OPENING_COUNT_MAX_LINES = 500;

export const bulkOpeningCountInputSchema = z.object({
  lines: z
    .array(
      z.object({
        skuId: z.uuid(),
        quantity: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(BULK_OPENING_COUNT_MAX_LINES),
});

export type BulkOpeningCountInput = z.infer<typeof bulkOpeningCountInputSchema>;
