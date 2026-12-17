import { z } from 'zod';
import { IMPORT_HISTORY_MAX_PAGE, INVENTORY_PAGE_SIZES } from '@/constants';

// The search params of the import page (T-38): the page of the history and the rows per
// page the footer offers (the same sizes as the other tables). A blank value means the
// default, as an empty form field sends it.
export const importHistorySearchSchema = z.object({
  page: z.preprocess(
    value => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(IMPORT_HISTORY_MAX_PAGE).optional(),
  ),
  pageSize: z.preprocess(
    value => (value === '' ? undefined : value),
    z.coerce
      .number()
      .refine(size =>
        (INVENTORY_PAGE_SIZES as readonly number[]).includes(size),
      )
      .optional(),
  ),
});

export type ImportHistorySearch = z.infer<typeof importHistorySearchSchema>;
