import { exportListingsRoute, withAccess } from '@/server';

// Exports the items or the platform products (Q-TPL-3): Admin only.
export const GET = withAccess('admin', (request, _context, access) =>
  exportListingsRoute(access.session.user.id, request),
);
