import type { CreatePurchaseRecordInput } from '@/schemas';
import type { PurchaseRecordView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the purchase record API (T-77). The API answers Admin only for writes.
export const createPurchaseRecord = (input: CreatePurchaseRecordInput) =>
  httpClient.post<PurchaseRecordView>('/api/purchase-records', input);

export const updatePurchaseRecord = (
  recordId: string,
  input: CreatePurchaseRecordInput,
) =>
  httpClient.patch<PurchaseRecordView>(
    `/api/purchase-records/${encodeURIComponent(recordId)}`,
    input,
  );

export const cancelPurchaseRecord = (recordId: string) =>
  httpClient.post<PurchaseRecordView>(
    `/api/purchase-records/${encodeURIComponent(recordId)}/cancel`,
  );
