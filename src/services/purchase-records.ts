import type { CreatePurchaseRecordInput, ReceiveRecordInput } from '@/schemas';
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

// Confirms the delivery of a waiting record (T-79, Admin only): adds the stock and the payable.
export const receivePurchaseRecord = (
  recordId: string,
  input: ReceiveRecordInput,
) =>
  httpClient.post<PurchaseRecordView>(
    `/api/purchase-records/${encodeURIComponent(recordId)}/receive`,
    input,
  );
