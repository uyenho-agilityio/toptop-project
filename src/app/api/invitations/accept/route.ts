import { acceptInvitationRoute } from '@/server';

// Accepts an invitation (T-12). Not wrapped by `withAccess`: the invitee is not
// a member yet, so the route checks only the session and the token.
export const POST = (request: Request) => acceptInvitationRoute(request);
