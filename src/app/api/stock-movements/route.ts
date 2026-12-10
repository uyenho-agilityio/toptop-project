import {
  listStockMovementsRoute,
  postStockMovementRoute,
  withAccess,
} from '@/server';

// The stock figure and history of one item (T-72): anyone who can open the inventory.
export const GET = withAccess(
  { module: 'inventory' },
  (request, _context, access) =>
    listStockMovementsRoute(
      access.session.user.id,
      new URL(request.url).searchParams.get('skuId') ?? '',
    ),
);

// Posts a manual movement (T-72): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  postStockMovementRoute(access.session.user.id, request),
);
