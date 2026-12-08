import { previewOrdersRoute, withAccess } from '@/server';

// Previews one TikTok Shop orders file (T-37): the counts and first rows of the import,
// nothing written. Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  previewOrdersRoute(access.session.user.id, request),
);
