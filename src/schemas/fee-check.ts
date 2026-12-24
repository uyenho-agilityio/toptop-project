import { z } from 'zod';

// The URL params of the fee check (T-144, spec m4-finance Q-FEE-2). The period is required and
// must be a day. Page and page size fall back to page 1 of 20 when a value is bad.

const FEE_CHECK_PAGE_SIZE_DEFAULT = 20;

const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const feeCheckSearchSchema = z.object({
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
    .refine(size => size >= 1 && size <= 100)
    .catch(FEE_CHECK_PAGE_SIZE_DEFAULT),
});

export type FeeCheckSearch = z.output<typeof feeCheckSearchSchema>;
