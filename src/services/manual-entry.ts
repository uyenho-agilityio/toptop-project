import type { ManualEntryInputText } from '@/schemas';
import type { ManualEntrySaved } from '@/types';
import { httpClient } from './httpClient';

// Client call to the manual entry API (T-40). The body is the text the form holds;
// the server validates it again with the same schema. Admin only.
export const createManualEntry = (input: ManualEntryInputText) =>
  httpClient.post<ManualEntrySaved>('/api/manual-entries', input);

// Changes the status and outcome of a hand-entered order from the order list (T-54,
// T-139). Admin only; the server answers 409 for an order that came from a file.
export const updateManualOrder = (
  orderId: string,
  input: { status: string; outcome?: string },
) =>
  httpClient.patch<{ id: string; outcome: string }>(
    `/api/manual-orders/${orderId}`,
    input,
  );
