import { splitStockIntoLotsRoute, withAccess } from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// Splits the stock on hand of one item into lots (T-67): Admin only.
export const POST = withAccess<ItemContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return splitStockIntoLotsRoute(access.session.user.id, id, request);
  },
);
