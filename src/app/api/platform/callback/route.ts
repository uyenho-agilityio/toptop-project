import { authorizationCallbackRoute, withAccess } from '@/server';

// The callback of a platform authorization (T-31A): Admin only, one-time state.
export const GET = withAccess('admin', async (request, _context, access) =>
  authorizationCallbackRoute(access.session.user.id, request),
);
