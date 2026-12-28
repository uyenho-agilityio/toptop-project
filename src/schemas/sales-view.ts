import { z } from 'zod';

// The tab of the Sales page, from `?view=` (spec m4-sales.md, Q-SAL-12). An unknown value falls
// back to the overview, like the other list params.
export const salesViewSchema = z.object({
  view: z
    .enum(['overview', 'products', 'customers', 'orders'])
    .catch('overview'),
});

export type SalesView = z.output<typeof salesViewSchema>['view'];
