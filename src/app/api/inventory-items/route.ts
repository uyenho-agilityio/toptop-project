import { createInventoryItemRoute, withAccess } from '@/server';

// Adds an inventory item (T-64): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  createInventoryItemRoute(access.session.user.id, request),
);
