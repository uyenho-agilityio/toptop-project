import {
  createUnitCostEstimateRoute,
  getUnitCostEstimateRoute,
  setUnitCostEstimateRoute,
  withAccess,
} from '@/server';

type ItemContext = { params: Promise<{ id: string }> };

// The estimated unit cost of one inventory item (T-157). The cost is money data: reading and
// changing it are both Admin only.
export const GET = withAccess<ItemContext>(
  'admin',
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

export const POST = withAccess<ItemContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return createUnitCostEstimateRoute(access.session.user.id, id, request);
  },
);
