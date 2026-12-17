import { getOrderDetailRoute, withAccess } from '@/server';

type OrderDetailContext = { params: Promise<{ id: string }> };

// One order for the side panel (T-55). The Sales grant is checked on the server.
export const GET = withAccess<OrderDetailContext>(
  { module: 'sales' },
  async (_request, context, access) => {
    const { id } = await context.params;
    return getOrderDetailRoute(access.session.user.id, id);
  },
);
