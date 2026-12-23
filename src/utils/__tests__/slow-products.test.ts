import { describe, expect, it } from 'vitest';
import type { SlowProductStats, SlowThresholds } from '@/types';
import {
  classifySlowProduct,
  rankSlowProducts,
  resolveSlowAsOf,
} from '../slow-products';

// Hand-worked examples (m4 T-52, design.md and plan.md R1). Defaults: under 3 orders, down 30%
// or more on net revenue against the prior 30 days, stock covering over 90 days.

const THRESHOLDS: SlowThresholds = {
  minOrders: 3,
  dropRate: 0.3,
  coverDays: 90,
};

const stats = (
  overrides: Partial<SlowProductStats> = {},
): SlowProductStats => ({
  itemId: 'item-a',
  itemName: 'A',
  ordersNow: 10,
  revenueNow: 1000,
  revenuePrior: 1000,
  unitsNow: 30,
  stock: 30,
  ...overrides,
});

describe('classifySlowProduct', () => {
  it('should return no reason when the item sells well and holds normal stock', () => {
    expect(classifySlowProduct(stats(), THRESHOLDS)).toEqual([]);
  });

  it('should flag few orders when the item has fewer than 3 orders', () => {
    expect(
      classifySlowProduct(stats({ ordersNow: 2, unitsNow: 2 }), THRESHOLDS),
    ).toContain('few_orders');
  });

  it('should not flag few orders at exactly 3 orders', () => {
    expect(
      classifySlowProduct(stats({ ordersNow: 3 }), THRESHOLDS),
    ).not.toContain('few_orders');
  });

  it('should flag down when net revenue fell exactly 30%', () => {
    expect(
      classifySlowProduct(
        stats({ revenueNow: 700, revenuePrior: 1000 }),
        THRESHOLDS,
      ),
    ).toContain('down');
  });

  it('should not flag down when net revenue fell 29%', () => {
    expect(
      classifySlowProduct(
        stats({ revenueNow: 710, revenuePrior: 1000 }),
        THRESHOLDS,
      ),
    ).not.toContain('down');
  });

  it('should not flag down when the prior window had no revenue', () => {
    expect(
      classifySlowProduct(
        stats({ revenueNow: 0, revenuePrior: 0 }),
        THRESHOLDS,
      ),
    ).not.toContain('down');
  });

  it('should flag long_stock when stock covers more than 90 days', () => {
    // 3 units a day (90 units in 30 days) and 271 in stock: 90.33 days.
    expect(
      classifySlowProduct(stats({ unitsNow: 90, stock: 271 }), THRESHOLDS),
    ).toContain('long_stock');
  });

  it('should not flag long_stock at exactly 90 days of cover', () => {
    // 3 units a day and 270 in stock: exactly 90 days.
    expect(
      classifySlowProduct(stats({ unitsNow: 90, stock: 270 }), THRESHOLDS),
    ).not.toContain('long_stock');
  });

  it('should flag long_stock when stock is held and nothing sold in 30 days', () => {
    expect(
      classifySlowProduct(
        stats({ unitsNow: 0, stock: 5, ordersNow: 0 }),
        THRESHOLDS,
      ),
    ).toContain('long_stock');
  });

  it('should not flag long_stock when there is no stock', () => {
    expect(
      classifySlowProduct(
        stats({ unitsNow: 0, stock: 0, ordersNow: 0 }),
        THRESHOLDS,
      ),
    ).not.toContain('long_stock');
  });

  it('should list every reason that applies', () => {
    expect(
      classifySlowProduct(
        stats({
          ordersNow: 1,
          unitsNow: 1,
          revenueNow: 100,
          revenuePrior: 1000,
          stock: 500,
        }),
        THRESHOLDS,
      ),
    ).toEqual(['few_orders', 'down', 'long_stock']);
  });

  it('should read the Admin thresholds instead of the defaults', () => {
    expect(
      classifySlowProduct(stats({ ordersNow: 4 }), {
        ...THRESHOLDS,
        minOrders: 5,
      }),
    ).toContain('few_orders');
  });
});

describe('rankSlowProducts', () => {
  it('should leave out items with no reason', () => {
    const rows = rankSlowProducts(
      [stats({ itemId: 'ok', itemName: 'OK' })],
      THRESHOLDS,
    );

    expect(rows).toEqual([]);
  });

  it('should put the item with the most reasons first, then the lowest revenue (three 10, one 50, two 900; all have 2 reasons)', () => {
    const rows = rankSlowProducts(
      [
        stats({
          itemId: 'one',
          itemName: 'One',
          ordersNow: 1,
          unitsNow: 1,
          revenueNow: 50,
          revenuePrior: 0,
        }),
        stats({
          itemId: 'two',
          itemName: 'Two',
          ordersNow: 1,
          unitsNow: 1,
          revenueNow: 900,
          revenuePrior: 1000,
          stock: 500,
        }),
        stats({
          itemId: 'three',
          itemName: 'Three',
          ordersNow: 2,
          unitsNow: 2,
          revenueNow: 10,
          revenuePrior: 0,
        }),
      ],
      THRESHOLDS,
    );

    expect(rows.map(row => row.itemId)).toEqual(['three', 'one', 'two']);
  });

  it('should set daysOfCover to null when nothing sold in the window', () => {
    const [row] = rankSlowProducts(
      [stats({ unitsNow: 0, stock: 5, ordersNow: 0 })],
      THRESHOLDS,
    );

    expect(row.daysOfCover).toBeNull();
  });

  it('should compute daysOfCover as stock over the average units per day', () => {
    const [row] = rankSlowProducts(
      [stats({ unitsNow: 90, stock: 270, ordersNow: 1 })],
      THRESHOLDS,
    );

    expect(row.daysOfCover).toBe(90);
  });
});

describe('resolveSlowAsOf', () => {
  const TODAY = '2026-12-23';

  it('should return the chosen day when it is a valid day on or before today', () => {
    expect(resolveSlowAsOf('2026-11-11', TODAY)).toBe('2026-11-11');
  });

  it('should return today when the value is missing', () => {
    expect(resolveSlowAsOf(undefined, TODAY)).toBe(TODAY);
  });

  it('should return today when the value is not a day', () => {
    expect(resolveSlowAsOf('11/11/2026', TODAY)).toBe(TODAY);
    expect(resolveSlowAsOf('2026-02-30', TODAY)).toBe(TODAY);
  });

  it('should return today when the day is in the future', () => {
    expect(resolveSlowAsOf('2026-12-24', TODAY)).toBe(TODAY);
  });

  it('should return today when the year is before 2000 (a partly typed year)', () => {
    expect(resolveSlowAsOf('0006-11-20', TODAY)).toBe(TODAY);
  });
});
