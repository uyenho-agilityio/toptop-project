import { z } from 'zod';
import {
  SHOP_NAME_MAX_LENGTH,
  SHOP_NAME_MIN_LENGTH,
  SHOP_PLATFORMS,
  SHOP_STATUSES,
} from '@/constants';

// The name of a shop: trimmed, 1 to 80 characters (Q-SHOP-3). Uniqueness per
// Business is checked on the server, not here.
export const shopNameSchema = z
  .string()
  .trim()
  .min(SHOP_NAME_MIN_LENGTH)
  .max(SHOP_NAME_MAX_LENGTH);

// Adding a shop: a name and one platform, which cannot change later (Q-SHOP-1).
export const createShopInputSchema = z.strictObject({
  name: shopNameSchema,
  platform: z.enum(SHOP_PLATFORMS),
});

// Changing a shop: a new name, or a new status, or both. A platform is refused
// (strict), so it cannot change through the API.
export const updateShopInputSchema = z
  .strictObject({
    name: shopNameSchema.optional(),
    status: z.enum(SHOP_STATUSES).optional(),
  })
  .refine(input => input.name !== undefined || input.status !== undefined, {
    message: 'Nothing to change',
  });

export type CreateShopInput = z.infer<typeof createShopInputSchema>;
export type UpdateShopInput = z.infer<typeof updateShopInputSchema>;

// The id of a shop in the URL. Anything that is not a UUID is not a shop.
export const shopIdSchema = z.uuid();
