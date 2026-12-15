import type { PurchaseRecordStatus } from '@/constants';
import type {
  LatestPurchaseRow,
  PriceHistoryRow,
  SupplierValueRow,
} from '@/types';

// Pure rules of the supplier analysis (T-81, spec m3-suppliers "Analysis"). The server reads
// the rows; these functions add them up and sort them, so the rules can be tested by hand.

export type DayRange = { from: string; to: string };

// Whether a `yyyy-mm-dd` day falls in the range, both ends included.
export const isDayInRange = (day: string, range: DayRange) =>
  day >= range.from && day <= range.to;

export type ValueLine = {
  supplierId: string;
  supplierName: string;
  orderDate: string;
  /** Received value of the line: unit price times the quantity that arrived. */
  value: number;
};

// Total received value per supplier, largest first; ties go by name.
export const valueBySupplierRows = (
  lines: readonly ValueLine[],
): Omit<SupplierValueRow, 'owed'>[] => {
  const bySupplier = new Map<string, Omit<SupplierValueRow, 'owed'>>();
  for (const line of lines) {
    const row = bySupplier.get(line.supplierId) ?? {
      supplierId: line.supplierId,
      supplierName: line.supplierName,
      value: 0,
      lastOrderDate: null,
    };
    row.value += line.value;
    if (row.lastOrderDate === null || line.orderDate > row.lastOrderDate)
      row.lastOrderDate = line.orderDate;
    bySupplier.set(line.supplierId, row);
  }
  return [...bySupplier.values()].sort(
    (a, b) => b.value - a.value || a.supplierName.localeCompare(b.supplierName),
  );
};

export type HistoryLine = {
  skuId: string;
  recordNumber: string;
  orderDate: string;
  supplierName: string;
  unitPrice: number;
  purchaseUnitName: string | null;
};

// The received unit prices of one item, newest order first.
export const priceHistoryRows = (
  lines: readonly HistoryLine[],
  skuId: string,
): PriceHistoryRow[] =>
  lines
    .filter(line => line.skuId === skuId)
    .sort(
      (a, b) =>
        b.orderDate.localeCompare(a.orderDate) ||
        b.recordNumber.localeCompare(a.recordNumber),
    )
    .map(line => ({
      recordNumber: line.recordNumber,
      orderDate: line.orderDate,
      supplierName: line.supplierName,
      unitPrice: line.unitPrice,
      purchaseUnitName: line.purchaseUnitName,
    }));

export type PurchaseLine = {
  recordNumber: string;
  orderDate: string;
  supplierName: string;
  status: PurchaseRecordStatus;
  total: number;
};

// The purchase records, newest order first; ties go to the newest number.
export const latestPurchaseRows = (
  records: readonly PurchaseLine[],
): LatestPurchaseRow[] =>
  [...records]
    .sort(
      (a, b) =>
        b.orderDate.localeCompare(a.orderDate) ||
        b.recordNumber.localeCompare(a.recordNumber),
    )
    .map(record => ({
      recordNumber: record.recordNumber,
      orderDate: record.orderDate,
      supplierName: record.supplierName,
      status: record.status,
      total: record.total,
    }));
