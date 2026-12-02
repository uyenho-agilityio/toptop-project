import { listMembersRoute, withAccess } from '@/server';

// The members of the caller's Business (T-18): Admin only.
export const GET = withAccess((_request, _context, access) =>
  listMembersRoute(access.session.user.id),
);
