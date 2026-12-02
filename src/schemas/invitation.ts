import { z } from 'zod';

// The body of an invitation request (T-11): one email, trimmed and lowercase.
export const invitationInputSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export type InvitationInput = z.infer<typeof invitationInputSchema>;

// The body of an accept request (T-12): the token from the invitation link.
export const invitationAcceptSchema = z.object({
  token: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),
});

export type InvitationAccept = z.infer<typeof invitationAcceptSchema>;
