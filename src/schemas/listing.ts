import { z } from 'zod';

// Validation of platform links (T-65, spec m3-catalog, Q-MAP-2, P-CAT-2). The same rules
// run in the form and on the server.

// One line of a link: an inventory item and a whole number of units above zero.
export const listingComponentSchema = z.object({
  skuId: z.uuid(),
  quantity: z.number().int().positive(),
});

export const confirmListingsInputSchema = z.object({
  action: z.enum(['single', 'combo', 'link']),
  listingIds: z.array(z.uuid()).min(1),
  components: z.array(listingComponentSchema),
});
