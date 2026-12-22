import {
  createItemsRoute,
  previewCreateItemsRoute,
  withAccess,
} from '@/server';

// The create action (Q-MAP-4): the preview (GET) and the run (POST). Admin only.
export const GET = withAccess('admin', (_request, _context, access) =>
  previewCreateItemsRoute(access.session.user.id),
);

export const POST = withAccess('admin', (_request, _context, access) =>
  createItemsRoute(access.session.user.id),
);
