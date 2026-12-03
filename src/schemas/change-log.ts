import { z } from 'zod';
import { CHANGE_LOG_MAX_PAGE, CHANGE_RECORD_TYPES } from '@/constants';

// A blank filter field in the URL means "not set", as an empty form field sends it.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(value => (value === '' ? undefined : value), schema.optional());

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// The search params of the change log page (T-08). Every field is optional.
export const changeLogSearchSchema = z.object({
  type: optional(z.enum(CHANGE_RECORD_TYPES)),
  from: optional(day),
  to: optional(day),
  page: optional(z.coerce.number().int().min(1).max(CHANGE_LOG_MAX_PAGE)),
});

export type ChangeLogSearch = z.infer<typeof changeLogSearchSchema>;
