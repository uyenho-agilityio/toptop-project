import type { PurchaseRecordStatus } from '@/constants';
import type { InventoryPaging } from './inventory';

// The supplier analysis (T-81, spec m3-suppliers "Analysis"). Money is whole VND.

// One supplier row of the by-supplier table: its received value in the period, what is still
// owed to it (current, not filtered by the period), and its last order date in the period.
export type SupplierValueRow = {
  supplierId: string;
  supplierName: string;
  value: number;
  owed: number;
  lastOrderDate: string | null;
};

// One received unit price of the chosen item (price history, Q-ANL-1 input).
export type PriceHistoryRow = {
  recordNumber: string;
  orderDate: string;
  supplierName: string;
  unitPrice: number;
  purchaseUnitName: string | null;
};

// One purchase record of the latest purchases table.
export type LatestPurchaseRow = {
  recordNumber: string;
  orderDate: string;
  supplierName: string;
  status: PurchaseRecordStatus;
  total: number;
};

// One page of a list, with its paging figures.
export type AnalysisPage<T> = {
  rows: T[];
  paging: InventoryPaging;
};

// A figure with its count of records (payables, as in T-80).
export type AnalysisAmount = {
  amount: number;
  count: number;
};

// An item that has a received purchase line: the choice of the price history.
export type PurchasedItem = {
  skuId: string;
  code: string;
  name: string;
};

// The whole analysis for one period and one item choice.
export type SupplierAnalysis = {
  range: { from: string; to: string };
  items: PurchasedItem[];
  figures: {
    purchaseValue: AnalysisAmount;
    incoming: AnalysisAmount;
    owed: AnalysisAmount;
    dueSoon: AnalysisAmount;
    overdue: AnalysisAmount;
  };
  suppliers: AnalysisPage<SupplierValueRow>;
  /** The price history of the chosen item; null when no item is chosen. */
  history: AnalysisPage<PriceHistoryRow> | null;
  latest: AnalysisPage<LatestPurchaseRow>;
};
