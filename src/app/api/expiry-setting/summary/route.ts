import { getExpirySummaryRoute, withAccess } from '@/server';

// How many items have a lot expiring within the warning window (T-68). Anyone with inventory
// access reads it.
export const GET = withAccess(
  { module: 'inventory' },
  (_request, _context, access) => getExpirySummaryRoute(access.session.user.id),
);
