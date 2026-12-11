import { recordPaymentRoute, withAccess } from '@/server';

type PurchaseRecordContext = { params: Promise<{ id: string }> };

// Records a payment on a waiting purchase record (T-78): Admin only.
export const POST = withAccess<PurchaseRecordContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return recordPaymentRoute(access.session.user.id, id, request);
  },
);
