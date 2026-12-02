import { z } from 'zod';
import { BUSINESS_NAME_MAX_LENGTH } from '@/constants';

// The body of a Business creation request (T-124): a name and the email of the
// person invited as its Admin. Both are trimmed; the email is lowercase.
export const businessInputSchema = z.object({
  name: z.string().trim().min(1).max(BUSINESS_NAME_MAX_LENGTH),
  adminEmail: z.string().trim().toLowerCase().pipe(z.email()),
});

export type BusinessInput = z.infer<typeof businessInputSchema>;
