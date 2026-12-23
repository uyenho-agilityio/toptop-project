import { describe, expect, it } from 'vitest';
import type { TopProductRow } from '@/types';
import { rankTopProducts } from '../top-products';

// Hand-worked examples (design-t51.md round 5, Gate 1): rank by net revenue or by quantity,
// cut to N, ties by SKU A to Z, a SKU with no valid sale is left out.

const row = (
  sku: string,
  revenue: number,
  quantity: number,
  shopId = 'shop-1',
): TopProductRow => ({
  key: `${shopId}:${sku}`,
  shopId,
  shopName: 'Shop 1',
  sku,
  productName: `Product ${sku}`,
  revenue,
  quantity,
});

describe('rankTopProducts', () => {
  it('should sort by revenue descending when the metric is revenue', () => {
    const rows = [row('B', 100, 1), row('A', 300, 1), row('C', 200, 1)];

    const ranked = rankTopProducts(rows, 'revenue', 10);

    expect(ranked.map(item => item.sku)).toEqual(['A', 'C', 'B']);
  });

  it('should sort by quantity descending when the metric is quantity', () => {
    const rows = [row('B', 900, 2), row('A', 100, 9), row('C', 500, 5)];

    const ranked = rankTopProducts(rows, 'quantity', 10);

    expect(ranked.map(item => item.sku)).toEqual(['A', 'C', 'B']);
  });

  it('should keep only the first N rows', () => {
    const rows = [
      row('A', 4, 1),
      row('B', 3, 1),
      row('C', 2, 1),
      row('D', 1, 1),
    ];

    expect(rankTopProducts(rows, 'revenue', 2).map(item => item.sku)).toEqual([
      'A',
      'B',
    ]);
  });

  it('should order equal values by SKU A to Z', () => {
    const rows = [row('Z', 100, 3), row('M', 100, 3), row('A', 100, 3)];

    const ranked = rankTopProducts(rows, 'revenue', 10);

    expect(ranked.map(item => item.sku)).toEqual(['A', 'M', 'Z']);
  });

  it('should order the same SKU on two shops by shop name when values are equal', () => {
    const rows = [
      { ...row('A', 100, 3, 'shop-2'), shopName: 'Shop Shopee' },
      { ...row('A', 100, 3, 'shop-1'), shopName: 'Shop TikTok' },
    ];

    const ranked = rankTopProducts(rows, 'revenue', 10);

    expect(ranked.map(item => item.shopName)).toEqual([
      'Shop Shopee',
      'Shop TikTok',
    ]);
  });

  it('should leave out a row with no quantity sold', () => {
    const rows = [row('A', 0, 0), row('B', 50, 1)];

    const ranked = rankTopProducts(rows, 'revenue', 10);

    expect(ranked.map(item => item.sku)).toEqual(['B']);
  });

  it('should keep a row with a sale of value 0 but a quantity', () => {
    const rows = [row('A', 0, 2), row('B', 50, 1)];

    const ranked = rankTopProducts(rows, 'revenue', 10);

    expect(ranked.map(item => item.sku)).toEqual(['B', 'A']);
  });

  it('should not change the rows it is given', () => {
    const rows = [row('B', 1, 1), row('A', 2, 1)];

    rankTopProducts(rows, 'revenue', 10);

    expect(rows.map(item => item.sku)).toEqual(['B', 'A']);
  });
});
