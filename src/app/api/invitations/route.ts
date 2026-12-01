import {
  createInvitationRoute,
  listInvitationsRoute,
  withAccess,
} from '@/server';

// Invitations of the caller's Business (T-11): list (GET) and create (POST).
export const GET = withAccess((_request, _context, access) =>
  listInvitationsRoute(access.session.user.id),
);

export const POST = withAccess((request, _context, access) =>
  createInvitationRoute(access.session.user.id, request),
);
