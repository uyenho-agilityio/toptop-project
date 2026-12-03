import { updateShopRoute, withAccess } from '@/server';

type ShopContext = { params: Promise<{ id: string }> };

// Renames, deactivates or reactivates a shop (T-30): Admin only. No DELETE:
// shops are never deleted.
export const PATCH = withAccess<ShopContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return updateShopRoute(access.session.user.id, id, request);
  },
);
