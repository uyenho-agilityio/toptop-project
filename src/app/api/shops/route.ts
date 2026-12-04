import { createShopRoute, listShopsRoute, withAccess } from '@/server';

// The shops of the caller's Business (T-30): Admin only.
export const GET = withAccess('admin', (_request, _context, access) =>
  listShopsRoute(access.session.user.id),
);

// Adds a shop to the caller's Business (T-30): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  createShopRoute(access.session.user.id, request),
);
