import { z } from 'zod';
import { INVENTORY_UNIT_MAX_LENGTH } from '@/constants';

// Validation of platform links (T-65, spec m3-catalog, Q-MAP-2, P-CAT-2). The same rules
// run in the form and on the server.

// One line of a link: an inventory item and a whole number of units above zero.
export const listingComponentSchema = z.object({
  skuId: z.uuid(),
  quantity: z.number().int().positive(),
});

// Confirming pending products (Q-MAP-4, Q-MAP-2). "Single item" keeps the draft item, which
// needs the Admin's unit of measure (D1); "combo" takes one or more items and "link" exactly
// one existing item. Only "single" can be confirmed in bulk (Q6).
export const confirmListingsInputSchema = z
  .object({
    action: z.enum(['single', 'combo', 'link']),
    listingIds: z.array(z.uuid()).min(1),
    components: z.array(listingComponentSchema),
    unit: z.string().trim().min(1).max(INVENTORY_UNIT_MAX_LENGTH).optional(),
  })
  .superRefine((input, ctx) => {
    if (input.action === 'single') {
      if (input.unit === undefined)
        ctx.addIssue({
          code: 'custom',
          message: 'A single item needs a unit of measure',
          path: ['unit'],
        });
      return;
    }
    if (input.listingIds.length !== 1)
      ctx.addIssue({
        code: 'custom',
        message: 'Only single items are confirmed in bulk',
        path: ['listingIds'],
      });
    if (input.action === 'combo' && input.components.length < 1)
      ctx.addIssue({
        code: 'custom',
        message: 'A combo needs at least one item',
        path: ['components'],
      });
    if (input.action === 'link' && input.components.length !== 1)
      ctx.addIssue({
        code: 'custom',
        message: 'A link names exactly one existing item',
        path: ['components'],
      });
  });

export type ConfirmListingsInput = z.input<typeof confirmListingsInputSchema>;
export type ListingComponentInput = z.input<typeof listingComponentSchema>;
