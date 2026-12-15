import { lookupSerialRoute, withAccess } from '@/server';

// Looks up one serial (T-136): anyone who can open the inventory.
export const GET = withAccess(
  { module: 'inventory' },
  (request, _context, access) =>
    lookupSerialRoute(access.session.user.id, request),
);
