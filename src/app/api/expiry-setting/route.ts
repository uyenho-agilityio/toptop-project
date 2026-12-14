import {
  getExpirySettingRoute,
  setExpirySettingRoute,
  withAccess,
} from '@/server';

// The expiry warning window of the Business (T-68). Reading needs the inventory; saving is
// Admin only.
export const GET = withAccess(
  { module: 'inventory' },
  (_request, _context, access) => getExpirySettingRoute(access.session.user.id),
);

export const PUT = withAccess('admin', (request, _context, access) =>
  setExpirySettingRoute(access.session.user.id, request),
);
