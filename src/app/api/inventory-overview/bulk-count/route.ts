import { postBulkOpeningCountRoute, withAccess } from '@/server';

// Enters the opening stock of items never counted (T-74). Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  postBulkOpeningCountRoute(access.session.user.id, request),
);
