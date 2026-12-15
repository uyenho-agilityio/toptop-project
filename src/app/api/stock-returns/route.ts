import { listStockReturnsRoute, withAccess } from '@/server';

// The returns awaiting receipt (T-73): anyone who can open the inventory.
export const GET = withAccess(
  { module: 'inventory' },
  (request, _context, access) =>
    listStockReturnsRoute(access.session.user.id, request),
);
