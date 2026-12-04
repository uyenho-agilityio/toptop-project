import { z } from 'zod';

// The callback of an authorization (T-31A). Every parameter is checked here; the
// shop is never taken from the query string (the state holds it).
export const authorizationCallbackSchema = z
  .object({
    // Base64url of 32 random bytes is 43 characters; a longer value is refused.
    state: z.string().min(43).max(128),
    code: z.string().min(1).max(2048).optional(),
    error: z.string().min(1).max(64).optional(),
  })
  .refine(input => input.code !== undefined || input.error !== undefined, {
    message: 'The callback needs a code or an error',
  });

// The Admin picks one platform shop from the returned list (Q-CON-5). Strict, so
// a token or a platform in the body is refused.
export const chooseShopInputSchema = z.strictObject({
  externalShopId: z.string().trim().min(1).max(64),
});

export type AuthorizationCallback = z.infer<typeof authorizationCallbackSchema>;
export type ChooseShopInput = z.infer<typeof chooseShopInputSchema>;
