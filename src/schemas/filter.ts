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

// A `yyyy-mm-dd` day that is a real calendar day (no 2026-13-45).
const isRealDay = (day: string) => {
  const time = Date.parse(`${day}T00:00:00Z`);
  return (
    !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day
  );
};

const dayRangeSchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isRealDay),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isRealDay),
});

// What the Overview's order read takes from the page (T-23): the two ranges and the
// shop ids, checked before any query. An empty shop list means no shop chosen.
export const overviewInputSchema = z.object({
  current: dayRangeSchema,
  previous: dayRangeSchema,
  shopIds: z.array(shopIdSchema),
});

export type OverviewInput = z.infer<typeof overviewInputSchema>;
