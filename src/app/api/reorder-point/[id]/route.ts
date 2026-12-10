import { getReorderPointRoute, withAccess } from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// The reorder point of one item (T-69): anyone who can open the inventory.
export const GET = withAccess<ItemContext>(
  { module: 'inventory' },
  async (_request, context, access) => {
    const { id } = await context.params;
    return getReorderPointRoute(access.session.user.id, id);
  },
);
