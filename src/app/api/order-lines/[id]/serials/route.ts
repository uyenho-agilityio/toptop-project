import { assignSerialsRoute, withAccess } from '@/server';

type OrderLineContext = { params: Promise<{ id: string }> };

// Links serials to an order line at packing (T-136): anyone who can open the inventory, so the
// packing and warehouse staff can record serials. Other inventory writes stay Admin only.
export const POST = withAccess<OrderLineContext>(
  { module: 'inventory' },
  async (request, context, access) => {
    const { id } = await context.params;
    return assignSerialsRoute(access.session.user.id, id, request);
  },
);
