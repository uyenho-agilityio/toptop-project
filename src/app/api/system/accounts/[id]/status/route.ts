import { accountStatusRoute, withAccess } from '@/server';

type AccountContext = { params: Promise<{ id: string }> };

// Locks, unlocks or deactivates an account (T-125): the System Admin only.
export const PATCH = withAccess<AccountContext>(
  'system-admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return accountStatusRoute(
      access.session.user.id,
      access.isSystemAdmin,
      id,
      request,
    );
  },
);
