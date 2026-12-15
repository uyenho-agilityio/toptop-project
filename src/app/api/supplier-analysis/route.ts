import { supplierAnalysisRoute, withAccess } from '@/server';

// The supplier analysis (T-81): Suppliers permission only (Q-PERM-2, Q-PERM-3).
export const GET = withAccess(
  { module: 'supplier' },
  (request, _context, access) =>
    supplierAnalysisRoute(access.session.user.id, new URL(request.url).search),
);
