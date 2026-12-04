import type { ManualEntryInputText } from '@/schemas';
import type { ManualEntrySaved } from '@/types';
import { httpClient } from './httpClient';

// Client call to the manual entry API (T-40). The body is the text the form holds;
// the server validates it again with the same schema. Admin only.
export const createManualEntry = (input: ManualEntryInputText) =>
  httpClient.post<ManualEntrySaved>('/api/manual-entries', input);
