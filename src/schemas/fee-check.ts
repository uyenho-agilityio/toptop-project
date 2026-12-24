import { z } from 'zod';

// The URL params of the fee check (T-144, spec m4-finance Q-FEE-2). The period is required and
// must be a day. Page and page size fall back to page 1 of 20 when a value is bad.

const FEE_CHECK_PAGE_SIZE_DEFAULT = 20;

// A day as YYYY-MM-DD that exists (2026-02-30 does not).
const isRealDay = (value: string) => {
  const day = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value
  );
};

const dayParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDay);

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
