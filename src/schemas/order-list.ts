import { z } from 'zod';
import {
  ORDER_LIST_DIRECTION_DEFAULT,
  ORDER_LIST_DIRECTIONS,
  ORDER_LIST_PAGE_SIZE_DEFAULT,
  ORDER_LIST_PAGE_SIZES,
  ORDER_LIST_SORT_DEFAULT,
  ORDER_LIST_SORT_KEYS,
  ORDER_OUTCOMES,
  ORDER_STATUSES,
  SHOP_PLATFORMS,
} from '@/constants';
import { shopIdSchema } from './shop';

// The URL params of the order list (T-54). Each param is checked on its own; a bad or
// missing value falls back to its default (or to All for a filter), never an error page.

const isRealDay = (day: string) => {
  const time = Date.parse(`${day}T00:00:00Z`);
  return (
    !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day
  );
};

const dayParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDay)
  .optional()
  .catch(undefined);

export const orderListSearchSchema = z.object({
  page: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .refine(page => page >= 1 && page <= 10_000)
    .catch(1),
  pageSize: z
    .string()
    .transform(Number)
    .refine(size => (ORDER_LIST_PAGE_SIZES as readonly number[]).includes(size))
    .catch(ORDER_LIST_PAGE_SIZE_DEFAULT),
  q: z.string().trim().catch(''),
  platform: z.enum(SHOP_PLATFORMS).optional().catch(undefined),
  shop: shopIdSchema.optional().catch(undefined),
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
  outcome: z.enum(ORDER_OUTCOMES).optional().catch(undefined),
  // The needs-attention card "System cancelled" opens the cancels made by the system (T-48).
  cancelledBy: z.literal('System').optional().catch(undefined),
  from: dayParam,
  to: dayParam,
  sort: z.enum(ORDER_LIST_SORT_KEYS).catch(ORDER_LIST_SORT_DEFAULT),
  dir: z.enum(ORDER_LIST_DIRECTIONS).catch(ORDER_LIST_DIRECTION_DEFAULT),
});

export type OrderListSearch = z.output<typeof orderListSearchSchema>;
