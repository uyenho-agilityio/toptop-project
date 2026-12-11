import { cancelPurchaseRecordRoute, withAccess } from '@/server';

type PurchaseRecordContext = { params: Promise<{ id: string }> };

// Cancels a waiting purchase record (T-77): Admin only. The record is kept.
export const POST = withAccess<PurchaseRecordContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return cancelPurchaseRecordRoute(access.session.user.id, id);
  },
);
