import { createPurchaseRecordRoute, withAccess } from '@/server';

// Adds a purchase record (T-77): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  createPurchaseRecordRoute(access.session.user.id, request),
);
