import { z } from 'zod';

// The body of an invitation request (T-11): one email, trimmed and lowercase.
export const invitationInputSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export type InvitationInput = z.infer<typeof invitationInputSchema>;
