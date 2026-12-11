import { updatePurchaseRecordRoute, withAccess } from '@/server';

type PurchaseRecordContext = { params: Promise<{ id: string }> };

// Changes a waiting purchase record (T-77): Admin only.
export const PATCH = withAccess<PurchaseRecordContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return updatePurchaseRecordRoute(access.session.user.id, id, request);
  },
);
