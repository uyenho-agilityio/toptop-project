import { chooseConnectionRoute, withAccess } from '@/server';

type ShopContext = { params: Promise<{ id: string }> };

// Picks the platform shop of a returned list (T-31A, Q-CON-5): Admin only.
export const POST = withAccess<ShopContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return chooseConnectionRoute(access.session.user.id, id, request);
  },
);
