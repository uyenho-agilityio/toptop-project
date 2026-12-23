import { z } from 'zod';
import { INVENTORY_PAGE_SIZE_DEFAULT, INVENTORY_PAGE_SIZES } from '@/constants';

// The URL params of the growth and margin matrix list (T-142). A bad value falls back to its
// default, never an error page: page 1 and the default rows per page for anything that is not a
// positive whole number or an allowed size (list-pagination rule).
const positivePage = z.coerce
  .string()
  .transform(value => Number(value))
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER))
  .catch(1);

const allowedPageSize = z.coerce
  .string()
  .transform(value => Number(value))
  .pipe(
    z
      .number()
      .refine(size =>
        (INVENTORY_PAGE_SIZES as readonly number[]).includes(size),
      ),
  )
  .catch(INVENTORY_PAGE_SIZE_DEFAULT);

export const growthMatrixSearchSchema = z.object({
  platform: z.string().catch(''),
  matrixPage: positivePage,
  matrixPageSize: allowedPageSize,
});

export type GrowthMatrixSearch = z.output<typeof growthMatrixSearchSchema>;
