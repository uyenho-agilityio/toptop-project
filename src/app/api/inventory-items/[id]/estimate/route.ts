import {
  getUnitCostEstimateRoute,
  setUnitCostEstimateRoute,
  withAccess,
} from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// The estimated unit cost of one inventory item (T-157). Reading needs the inventory view;
// changing it is Admin only.
export const GET = withAccess<ItemContext>(
  { module: 'inventory' },
  async (_request, context, access) => {
    const { id } = await context.params;
    return getUnitCostEstimateRoute(access.session.user.id, id);
  },
);

export const PUT = withAccess<ItemContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return setUnitCostEstimateRoute(access.session.user.id, id, request);
  },
);
