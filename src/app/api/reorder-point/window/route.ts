import {
  getReorderWindowRoute,
  setReorderWindowRoute,
  withAccess,
} from '@/server';

// The Business's reorder window (T-69). Reading needs the inventory; saving is Admin only.
export const GET = withAccess(
  { module: 'inventory' },
  (_request, _context, access) => getReorderWindowRoute(access.session.user.id),
);

export const PUT = withAccess('admin', (request, _context, access) =>
  setReorderWindowRoute(access.session.user.id, request),
);
