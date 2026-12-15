import { listWaitingSerialsRoute, withAccess } from '@/server';

// The order lines still missing serials (T-136): anyone who can open the inventory.
export const GET = withAccess(
  { module: 'inventory' },
  (_request, _context, access) =>
    listWaitingSerialsRoute(access.session.user.id),
);
