import type { PayablesSummary } from '@/utils';
import { httpClient } from './httpClient';

// Client call to the payables API (T-80). The figures are worked out on the server; only a
// User with the Suppliers permission gets them.

export const getPayables = () =>
  httpClient.get<PayablesSummary>('/api/payables');
