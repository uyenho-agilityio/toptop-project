import { z } from 'zod';
import {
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

// The movement history filters (T-75, AC4): type, effective date range, item search and page.
export const movementFilterSchema = z
  .object({
    type: z.preprocess(blankAsMissing, z.enum(STOCK_MOVEMENT_TYPES).optional()),
    from: z.preprocess(blankAsMissing, dayText.optional()),
    to: z.preprocess(blankAsMissing, dayText.optional()),
    q: z.preprocess(blankAsMissing, z.string().trim().max(80).optional()),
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
  })
  .refine(filter => !filter.from || !filter.to || filter.from <= filter.to, {
    message: 'The end date is before the start date',
  });
