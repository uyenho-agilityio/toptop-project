import { z } from 'zod';
import { CUSTOM_PERIOD, DEFAULT_PERIOD, PERIODS } from '@/constants';
import { reportPagingShape } from './inventory-report';

// The supplier analysis (T-81, spec m3-suppliers "Analysis"). Filters come from the URL; a
// blank value means "not set". Each of the three lists pages on its own parameters, so a page
// change in one list keeps the other two where they are.

const blankAsMissing = (value: unknown) => (value === '' ? undefined : value);

const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date is yyyy-mm-dd');

export const supplierAnalysisQuerySchema = z.object({
  period: z.preprocess(
    blankAsMissing,
    z
      .enum([...PERIODS, CUSTOM_PERIOD])
      .optional()
      .transform(value => value ?? DEFAULT_PERIOD),
  ),
  from: z.preprocess(blankAsMissing, dayText.optional()),
  to: z.preprocess(blankAsMissing, dayText.optional()),
  item: z.preprocess(blankAsMissing, z.uuid().optional()),
  supplierPage: reportPagingShape.page,
  supplierPageSize: reportPagingShape.pageSize,
  historyPage: reportPagingShape.page,
  historyPageSize: reportPagingShape.pageSize,
  latestPage: reportPagingShape.page,
  latestPageSize: reportPagingShape.pageSize,
});

export type SupplierAnalysisQuery = z.infer<typeof supplierAnalysisQuerySchema>;
