import type { PurchaseRecordStatus, PurchaseUnitKind } from '@/constants';

// A purchase record as the Suppliers section and the API show it (T-77). Money is whole
// VND. A line keeps the purchase unit and factor from the time it was saved (Q-PUR-3).
export type PurchaseRecordLineView = {
  skuId: string;
  itemCode: string;
  quantity: number;
  unitKind: PurchaseUnitKind;
  purchaseUnitName: string | null;
  conversionFactor: number;
  stockQuantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type PurchaseRecordView = {
  id: string;
  number: string;
  status: PurchaseRecordStatus;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  dueDate: string | null;
  depositAmount: number;
  total: number;
  lines: PurchaseRecordLineView[];
};

// The purchase records of the Business, ordered by number.
export type PurchaseRecordListPage = {
  records: PurchaseRecordView[];
};
