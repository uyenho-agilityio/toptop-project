import { importOrdersRoute, withAccess } from '@/server';

// Imports one TikTok Shop orders file into a shop (T-37): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  importOrdersRoute(access.session.user.id, request),
);
