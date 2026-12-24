import { markClaimRoute, withAccess } from '@/server';

type ClaimContext = { params: Promise<{ id: string }> };

// Marks or unmarks an order as claimed (T-143, Q-CLM-3): the Admin only.
export const PUT = withAccess<ClaimContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return markClaimRoute(access.session.user.id, id, request);
  },
);
