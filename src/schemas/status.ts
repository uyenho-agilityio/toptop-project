import { z } from 'zod';
import { STATUS_ACTIVE, STATUS_SUSPENDED } from '@/constants';

// The body of a status change (T-125): the status the account or Business
// moves to. `suspended` locks or deactivates; `active` unlocks.
export const statusChangeInputSchema = z.object({
  status: z.enum([STATUS_ACTIVE, STATUS_SUSPENDED]),
});

export type StatusChangeInput = z.infer<typeof statusChangeInputSchema>;
