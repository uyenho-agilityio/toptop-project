import type { SupplierStatus } from '@/constants';

// A supplier as the list and the API show it (T-76). Empty optional text is null and
// empty days are null. No purchase money is part of it (Q-PERM-2 keeps money behind the
// Suppliers permission, and this view carries none).
export type SupplierView = {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  leadTimeDays: number | null;
  creditDays: number | null;
  status: SupplierStatus;
};

// The Suppliers tab: every supplier of the Business, by name.
export type SupplierListPage = {
  suppliers: SupplierView[];
};
