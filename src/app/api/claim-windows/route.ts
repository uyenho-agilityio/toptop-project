import {
  getClaimWindowsRoute,
  saveClaimWindowRoute,
  withAccess,
} from '@/server';

// The Response window per platform (T-143, Q-CLM-2). Reading needs the Sales grant; saving is
// Admin only.
export const GET = withAccess(
  { module: 'sales' },
  (_request, _context, access) => getClaimWindowsRoute(access.session.user.id),
);

export const PUT = withAccess('admin', (request, _context, access) =>
  saveClaimWindowRoute(access.session.user.id, request),
);
