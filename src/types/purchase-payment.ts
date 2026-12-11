import type { PaymentSource, PaymentStatus } from '@/constants';

// A payment as the Suppliers tab shows it (T-78). A cancelled payment stays in the list,
// with its reason.
export type PurchasePaymentView = {
  id: string;
  amount: number;
  paidOn: string;
  source: PaymentSource;
  note: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type { PaymentStatus };
