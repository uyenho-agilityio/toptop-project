import type {
  PaymentStatus,
  PurchaseRecordStatus,
  PurchaseUnitKind,
  TrackingMode,
} from '@/constants';
import type { PurchasePaymentView } from './purchase-payment';

// A purchase record as the Suppliers section and the API show it (T-77). Money is whole
// VND. A line keeps the purchase unit and factor from the time it was saved (Q-PUR-3).
export type PurchaseRecordLineView = {
  /** The line's id, used to confirm its delivery (T-79). */
  lineId: string;
  skuId: string;
  itemCode: string;
  quantity: number;
  unitKind: PurchaseUnitKind;
  purchaseUnitName: string | null;
  conversionFactor: number;
  stockQuantity: number;
  unitPrice: number;
  lineTotal: number;
  /** How the item is tracked; a lot item asks for a lot code and an expiry date (T-79). */
  trackingMode: TrackingMode;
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
  /** Calculated (T-78): the payment status and the amount still owed. */
  paymentStatus: PaymentStatus;
  amountOwed: number;
  payments: PurchasePaymentView[];
};

// The purchase records of the Business, ordered by number.
export type PurchaseRecordListPage = {
  records: PurchaseRecordView[];
  /** The main supplier of each item that has one, by item id (Q-SUP-1). */
  mainSuppliers: Record<string, string>;
};

// An item the form can choose (T-77): an active item of the Business, with its purchase
// unit when it has one.
export type PurchaseItemOption = {
  skuId: string;
  code: string;
  name: string;
  unit: string;
  purchaseUnit: { name: string; factor: number } | null;
};
