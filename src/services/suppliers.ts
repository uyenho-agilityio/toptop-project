import type { CreateSupplierInput, UpdateSupplierInput } from '@/schemas';
import type { SupplierView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the supplier API (T-76). The API answers Admin only for writes; the
// list itself is read on the server with the Suppliers tab.
export const createSupplier = (input: CreateSupplierInput) =>
  httpClient.post<SupplierView>('/api/suppliers', input);

export const updateSupplier = (
  supplierId: string,
  input: UpdateSupplierInput,
) =>
  httpClient.patch<SupplierView>(
    `/api/suppliers/${encodeURIComponent(supplierId)}`,
    input,
  );
