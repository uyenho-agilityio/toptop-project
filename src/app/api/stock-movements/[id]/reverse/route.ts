import { reverseStockMovementRoute, withAccess } from '@/server';

type MovementContext = { params: Promise<{ id: string }> };

// Reverses one posted movement with an opposite line (T-72): Admin only.
export const POST = withAccess<MovementContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return reverseStockMovementRoute(access.session.user.id, id, request);
  },
);
