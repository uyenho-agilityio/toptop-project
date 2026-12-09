import { createSupplierRoute, withAccess } from '@/server';

// Adds a supplier (T-76): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  createSupplierRoute(access.session.user.id, request),
);
