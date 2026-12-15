import { assignSerialsRoute, withAccess } from '@/server';

type OrderLineContext = { params: Promise<{ id: string }> };

// Links serials to an order line at packing (T-136): anyone who can open the inventory.
export const POST = withAccess<OrderLineContext>(
  { module: 'inventory' },
  async (request, context, access) => {
    const { id } = await context.params;
    return assignSerialsRoute(access.session.user.id, id, request);
  },
);
