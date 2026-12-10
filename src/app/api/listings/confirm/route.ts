import { confirmListingsRoute, withAccess } from '@/server';

// Confirms pending platform products (T-65): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  confirmListingsRoute(access.session.user.id, request),
);
