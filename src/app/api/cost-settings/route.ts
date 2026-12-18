import {
  getCostSettingsRoute,
  setCostSettingRoute,
  withAccess,
} from '@/server';

// The cost settings per platform (T-26). Reading needs the inventory view; saving is Admin only.
export const GET = withAccess(
  { module: 'inventory' },
  (_request, _context, access) => getCostSettingsRoute(access.session.user.id),
);

export const PUT = withAccess('admin', (request, _context, access) =>
  setCostSettingRoute(access.session.user.id, request),
);
