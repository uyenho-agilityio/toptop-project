import { payablesRoute, withAccess } from '@/server';

// The payables figures (T-80): Suppliers permission only.
export const GET = withAccess(
  { module: 'supplier' },
  (_request, _context, access) => payablesRoute(access.session.user.id),
);
