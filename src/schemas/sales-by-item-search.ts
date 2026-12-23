import { z } from 'zod';

// The URL params of the Platforms tab (T-50). An empty value means no filter; a bad value
// falls back to no filter, never an error page.
export const salesByItemSearchSchema = z.object({
  platform: z.string().catch(''),
  item: z.string().catch(''),
});

export type SalesByItemSearch = z.output<typeof salesByItemSearchSchema>;
