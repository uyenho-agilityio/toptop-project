import { listLotsRoute, splitStockIntoLotsRoute, withAccess } from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// Splits the stock on hand of one item into lots (T-67): Admin only.
export const POST = withAccess<ItemContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return splitStockIntoLotsRoute(access.session.user.id, id, request);
  },
);

// The lots of one item with their balances (T-68): anyone with inventory access.
export const GET = withAccess<ItemContext>(
  { module: 'inventory' },
  async (_request, context, access) => {
    const { id } = await context.params;
    return listLotsRoute(access.session.user.id, id);
  },
);
