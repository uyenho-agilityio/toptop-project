import { z } from 'zod';
import { INVENTORY_UNIT_MAX_LENGTH } from '@/constants';

// Validation of platform links (T-65, spec m3-catalog, Q-MAP-2, P-CAT-2). The same rules
// run in the form and on the server.

// One line of a link: an inventory item and a whole number of units above zero.
export const listingComponentSchema = z.object({
  skuId: z.uuid(),
  quantity: z.number().int().positive(),
});

// Confirming pending products (Q-MAP-4). "Single item" keeps the draft item, which needs
// the Admin's unit of measure (D1); "combo" and "link" remove the draft, so need none.
export const confirmListingsInputSchema = z
  .object({
    action: z.enum(['single', 'combo', 'link']),
    listingIds: z.array(z.uuid()).min(1),
    components: z.array(listingComponentSchema),
    unit: z.string().trim().min(1).max(INVENTORY_UNIT_MAX_LENGTH).optional(),
  })
  .refine(input => input.action !== 'single' || input.unit !== undefined, {
    message: 'A single item needs a unit of measure',
    path: ['unit'],
  });
