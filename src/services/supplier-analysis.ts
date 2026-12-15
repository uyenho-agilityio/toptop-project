import type { SupplierAnalysis } from '@/types';
import { httpClient } from './httpClient';

// Client call to the supplier analysis API (T-81). The figures are worked out on the server;
// only a User with the Suppliers permission gets them. The call passes the URL's query string
// (filters and paging) on as it is.

export const getSupplierAnalysis = (search: string) =>
  httpClient.get<SupplierAnalysis>(`/api/supplier-analysis${search}`);
