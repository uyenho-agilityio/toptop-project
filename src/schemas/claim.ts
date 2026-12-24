import { z } from 'zod';
import {
  CLAIM_KINDS,
  CLAIM_NOTE_MAX,
  CLAIM_PAGE_SIZE_DEFAULT,
  CLAIM_PAGE_SIZES,
  CLAIM_PAYMENTS,
  CLAIM_TAB_DEFAULT,
  CLAIM_TABS,
  CLAIM_WINDOW_HOURS_MAX,
  CLAIM_WINDOW_HOURS_MIN,
  SHOP_PLATFORMS,
} from '@/constants';

// The URL params of the claim list (T-143). Each param falls back to its default; a bad value
// never shows an error page.

const dayParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);

export const claimListSearchSchema = z.object({
  tab: z.enum(CLAIM_TABS).catch(CLAIM_TAB_DEFAULT),
  kind: z.enum(CLAIM_KINDS).catch('all'),
  payment: z.enum(CLAIM_PAYMENTS).catch('all'),
  platform: z.enum(SHOP_PLATFORMS).optional().catch(undefined),
  q: z.string().trim().catch(''),
  from: dayParam,
  to: dayParam,
  page: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .refine(page => page >= 1 && page <= 10_000)
    .catch(1),
  pageSize: z
    .string()
    .transform(Number)
    .refine(size => (CLAIM_PAGE_SIZES as readonly number[]).includes(size))
    .catch(CLAIM_PAGE_SIZE_DEFAULT),
});

export type ClaimListSearch = z.output<typeof claimListSearchSchema>;

// The Admin's claim mark (Q-CLM-3): claimed or not, with an optional note.
export const claimMarkInputSchema = z.object({
  claimed: z.boolean(),
  note: z.string().trim().max(CLAIM_NOTE_MAX).optional(),
});

// The Admin's Response window for one platform (Q-CLM-2).
export const claimWindowInputSchema = z.object({
  platform: z.enum(SHOP_PLATFORMS),
  hours: z
    .number()
    .int()
    .min(CLAIM_WINDOW_HOURS_MIN)
    .max(CLAIM_WINDOW_HOURS_MAX),
});
