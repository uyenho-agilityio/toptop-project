import { createManualEntryRoute, withAccess } from '@/server';

// Saves one manual entry (T-40): Admin only.
export const POST = withAccess('admin', (request, _context, access) =>
  createManualEntryRoute(access.session.user.id, request),
);
