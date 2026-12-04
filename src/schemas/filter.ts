import { z } from 'zod';
import { SHOP_PLATFORMS } from '@/constants';
import { shopIdSchema } from './shop';

// The platform and shop params of the URL (spec m2-shops-connections, T-23). A bad
// or foreign value becomes undefined, which is All, with no error page.
export const filterParamsSchema = z.object({
  platform: z.enum(SHOP_PLATFORMS).optional().catch(undefined),
  shop: shopIdSchema.optional().catch(undefined),
});

export type FilterParams = z.infer<typeof filterParamsSchema>;
