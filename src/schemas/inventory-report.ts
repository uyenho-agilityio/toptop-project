import { z } from 'zod';
import {
  INVENTORY_PAGE_SIZE_DEFAULT,
  INVENTORY_PAGE_SIZES,
  REPORT_SECTION_DEFAULT,
  REPORT_SECTIONS,
  STOCK_MOVEMENT_TYPES,
} from '@/constants';

// The Reports tab (T-75, spec m3-inventory). Filters come from the URL; a blank value means
// "all" and is dropped, as on the Items tab.

const blankAsMissing = (value: unknown) => (value === '' ? undefined : value);

export const reportSectionSchema = z.preprocess(
  value => (value === undefined ? REPORT_SECTION_DEFAULT : value),
  z.enum(REPORT_SECTIONS),
);

const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date is yyyy-mm-dd');

// The paging of every report list (list-pagination rule): the page from 1, and the rows per
// page from the footer's list; blank means the first page and the default size.
export const reportPagingShape = {
  page: z.preprocess(
    blankAsMissing,
    z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(10_000))
      .optional()
      .transform(value => value ?? 1),
  ),
  pageSize: z.preprocess(
    blankAsMissing,
    z
      .string()
      .transform(Number)
      .pipe(
        z.union(
          INVENTORY_PAGE_SIZES.map(size => z.literal(size)) as [
            z.ZodLiteral<5>,
            z.ZodLiteral<10>,
            z.ZodLiteral<15>,
            z.ZodLiteral<20>,
          ],
        ),
      )
      .optional()
      .transform(value => value ?? INVENTORY_PAGE_SIZE_DEFAULT),
  ),
};

export const reportPagingSchema = z.object(reportPagingShape);

// The movement history filters (T-75, AC4): type, effective date range, item search and paging.
export const movementFilterSchema = z
  .object({
    type: z.preprocess(blankAsMissing, z.enum(STOCK_MOVEMENT_TYPES).optional()),
    from: z.preprocess(blankAsMissing, dayText.optional()),
    to: z.preprocess(blankAsMissing, dayText.optional()),
    q: z.preprocess(blankAsMissing, z.string().trim().max(80).optional()),
    ...reportPagingShape,
  })
  .refine(filter => !filter.from || !filter.to || filter.from <= filter.to, {
    message: 'The end date is before the start date',
  });
