import { describe, expect, it } from 'vitest';
import {
  isDayInRange,
  latestPurchaseRows,
  priceHistoryRows,
  valueBySupplierRows,
} from '../supplier-analysis';

// Supplier analysis (T-81, spec m3-suppliers "Analysis"). Expected figures are worked out by
// hand from the rows below.

const SUP_A = 'sup-a';
const SUP_B = 'sup-b';

describe('isDayInRange', () => {
  it('should include both ends of the range', () => {
    const range = { from: '2026-12-01', to: '2026-12-14' };

    expect(isDayInRange('2026-12-01', range)).toBe(true);
    expect(isDayInRange('2026-12-14', range)).toBe(true);
    expect(isDayInRange('2026-11-30', range)).toBe(false);
    expect(isDayInRange('2026-12-15', range)).toBe(false);
  });
});

describe('valueBySupplierRows', () => {
  it('should add up the received value per supplier and sort by value, largest first', () => {
    const rows = valueBySupplierRows([
      {
        supplierId: SUP_A,
        supplierName: 'Alpha',
        orderDate: '2026-12-02',
        value: 300000,
      },
      {
        supplierId: SUP_B,
        supplierName: 'Beta',
        orderDate: '2026-12-05',
        value: 900000,
      },
      {
        supplierId: SUP_A,
        supplierName: 'Alpha',
        orderDate: '2026-12-09',
        value: 200000,
      },
    ]);

    expect(rows).toEqual([
      {
        supplierId: SUP_B,
        supplierName: 'Beta',
        value: 900000,
        lastOrderDate: '2026-12-05',
      },
      {
        supplierId: SUP_A,
        supplierName: 'Alpha',
        value: 500000,
        lastOrderDate: '2026-12-09',
      },
    ]);
  });

  it('should return no rows when nothing was received', () => {
    expect(valueBySupplierRows([])).toEqual([]);
  });
});

describe('priceHistoryRows', () => {
  const lines = [
    {
      skuId: 'sku-1',
      recordNumber: 'PO-0001',
      orderDate: '2026-12-01',
      supplierName: 'Alpha',
      unitPrice: 10000,
      purchaseUnitName: 'box',
    },
    {
      skuId: 'sku-2',
      recordNumber: 'PO-0002',
      orderDate: '2026-12-03',
      supplierName: 'Beta',
      unitPrice: 5000,
      purchaseUnitName: null,
    },
    {
      skuId: 'sku-1',
      recordNumber: 'PO-0003',
      orderDate: '2026-12-08',
      supplierName: 'Beta',
      unitPrice: 12000,
      purchaseUnitName: 'box',
    },
  ];

  it('should keep only the lines of the chosen item, newest first', () => {
    expect(priceHistoryRows(lines, 'sku-1')).toEqual([
      {
        recordNumber: 'PO-0003',
        orderDate: '2026-12-08',
        supplierName: 'Beta',
        unitPrice: 12000,
        purchaseUnitName: 'box',
      },
      {
        recordNumber: 'PO-0001',
        orderDate: '2026-12-01',
        supplierName: 'Alpha',
        unitPrice: 10000,
        purchaseUnitName: 'box',
      },
    ]);
  });

  it('should return no rows for an item that was never received in the period', () => {
    expect(priceHistoryRows(lines, 'sku-9')).toEqual([]);
  });
});

describe('latestPurchaseRows', () => {
  it('should sort the records by order date, newest first, then by number, newest number first', () => {
    const rows = latestPurchaseRows([
      {
        recordNumber: 'PO-0001',
        orderDate: '2026-12-02',
        supplierName: 'Alpha',
        status: 'received',
        total: 100000,
      },
      {
        recordNumber: 'PO-0003',
        orderDate: '2026-12-09',
        supplierName: 'Beta',
        status: 'waiting',
        total: 50000,
      },
      {
        recordNumber: 'PO-0002',
        orderDate: '2026-12-09',
        supplierName: 'Alpha',
        status: 'received',
        total: 70000,
      },
    ]);

    expect(rows.map(row => row.recordNumber)).toEqual([
      'PO-0003',
      'PO-0002',
      'PO-0001',
    ]);
  });
});
