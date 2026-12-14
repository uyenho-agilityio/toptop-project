import type { BulkOpeningCountInput } from '@/schemas';
import type { BulkOpeningCountResult } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the Inventory overview API (T-74). The figures are read on the page; the
// bulk entry of opening stock is Admin only and checked on the server.

export const postBulkOpeningCount = (input: BulkOpeningCountInput) =>
  httpClient.post<BulkOpeningCountResult>(
    '/api/inventory-overview/bulk-count',
    input,
  );
