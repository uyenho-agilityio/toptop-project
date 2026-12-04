import { disconnectConnectionRoute, withAccess } from '@/server';

type ShopContext = { params: Promise<{ id: string }> };

// Disconnects a shop (T-31A, Q-CON-8): Admin only.
export const POST = withAccess<ShopContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return disconnectConnectionRoute(access.session.user.id, id);
  },
);
