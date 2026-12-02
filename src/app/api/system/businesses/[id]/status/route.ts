import { businessStatusRoute, withAccess } from '@/server';

type BusinessContext = { params: Promise<{ id: string }> };

// Locks, unlocks or deactivates a Business (T-125): the System Admin only.
export const PATCH = withAccess<BusinessContext>(
  'system-admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return businessStatusRoute(
      access.session.user.id,
      access.isSystemAdmin,
      id,
      request,
    );
  },
);
