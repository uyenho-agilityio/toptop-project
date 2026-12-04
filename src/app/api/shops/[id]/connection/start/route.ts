import { startConnectionRoute, withAccess } from '@/server';

type ShopContext = { params: Promise<{ id: string }> };

// Starts the authorization of one shop (T-31A): Admin only. Redirects to the
// platform's authorization page.
export const GET = withAccess<ShopContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return startConnectionRoute(access.session.user.id, id);
  },
);
