import { getFeeCheckForRequest, withAccess } from '@/server';

// The fee check (T-144): Admin only; the service checks the role.
export const GET = withAccess(
  { module: 'finance' },
  (request, _context, access) =>
    getFeeCheckForRequest(access.session.user.id, new URL(request.url)),
);
