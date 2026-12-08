import { updateInventoryItemRoute, withAccess } from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// Changes or deactivates one inventory item (T-64): Admin only.
export const PATCH = withAccess<ItemContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return updateInventoryItemRoute(access.session.user.id, id, request);
  },
);
