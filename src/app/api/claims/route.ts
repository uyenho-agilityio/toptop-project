import { getClaimListRoute, withAccess } from '@/server';

// The claim list (T-143): anyone with the Sales grant reads it.
export const GET = withAccess(
  { module: 'sales' },
  (request, _context, access) =>
    getClaimListRoute(access.session.user.id, new URL(request.url)),
);
