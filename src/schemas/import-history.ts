import { z } from 'zod';
import { IMPORT_HISTORY_MAX_PAGE } from '@/constants';

// The search params of the import page (T-38): the page of the history. A blank
// page means the first page, as an empty form field sends it.
export const importHistorySearchSchema = z.object({
  page: z.preprocess(
    value => (value === '' ? undefined : value),
    z.coerce.number().int().min(1).max(IMPORT_HISTORY_MAX_PAGE).optional(),
  ),
});

export type ImportHistorySearch = z.infer<typeof importHistorySearchSchema>;
