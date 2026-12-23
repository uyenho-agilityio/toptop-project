import { z } from 'zod';

// The URL param of the top-products lists (T-51): the number of rows, 5, 10 or 20.
// A missing or bad value falls back to 10, never an error page.
export const topProductsSearchSchema = z.object({
  top: z
    .union([z.literal('5'), z.literal('10'), z.literal('20')])
    .transform(value => Number(value))
    .catch(10),
});

export type TopProductsSearch = z.output<typeof topProductsSearchSchema>;
