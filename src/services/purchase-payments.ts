import type { CancelPaymentInput, RecordPaymentInput } from '@/schemas';
import type { PurchaseRecordView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the payment API of a purchase record (T-78). The API answers Admin only
// for these writes.
export const recordPurchasePayment = (
  recordId: string,
  input: RecordPaymentInput,
) =>
  httpClient.post<PurchaseRecordView>(
    `/api/purchase-records/${encodeURIComponent(recordId)}/payments`,
    input,
  );

export const cancelPurchaseRecordPayment = (
  recordId: string,
  paymentId: string,
  input: CancelPaymentInput,
) =>
  httpClient.post<PurchaseRecordView>(
    `/api/purchase-records/${encodeURIComponent(recordId)}/payments/${encodeURIComponent(paymentId)}/cancel`,
    input,
  );
