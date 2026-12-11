import { cancelPaymentRoute, withAccess } from '@/server';

type PaymentContext = {
  params: Promise<{ id: string; paymentId: string }>;
};

// Cancels a payment with a reason (T-78): Admin only. The payment is kept.
export const POST = withAccess<PaymentContext>(
  'admin',
  async (request, context, access) => {
    const { id, paymentId } = await context.params;
    return cancelPaymentRoute(access.session.user.id, id, paymentId, request);
  },
);
