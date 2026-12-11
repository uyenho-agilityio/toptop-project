import { receiveRecordRoute, withAccess } from '@/server';

type PurchaseRecordContext = { params: Promise<{ id: string }> };

// Confirms the delivery of a waiting purchase record (T-79): Admin only.
export const POST = withAccess<PurchaseRecordContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return receiveRecordRoute(access.session.user.id, id, request);
  },
);
