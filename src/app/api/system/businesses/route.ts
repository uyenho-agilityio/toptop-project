import { createBusinessRoute, withAccess } from '@/server';

// Creates a Business and invites its Admin (T-124). Only the System Admin.
export const POST = withAccess((request, _context, access) =>
  createBusinessRoute(access.session.user.id, access.isSystemAdmin, request),
);
