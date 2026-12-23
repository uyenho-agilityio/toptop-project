import { describe, expect, it } from 'vitest';
import type { ProblemProductStats, ProblemThresholds } from '@/types';
import {
  classifyProblemProduct,
  mainOutcomeOf,
  rankProblemProducts,
} from '../problem-products';

// Products with problems (T-53, design-t53.md). Defaults: cancelled or returned on 10% or more of
// at least 10 orders, revenue down 30% or more against the prior 30 days, stock out, or stock
// covering 7 days or less of sales (valid units over 30 days).

const THRESHOLDS: ProblemThresholds = {
  minOrders: 10,
  dropRate: 0.3,
  returnRate: 0.1,
  coverDays: 7,
};

const stats = (
  overrides: Partial<ProblemProductStats> = {},
): ProblemProductStats => ({
  itemId: 'item-a',
  itemName: 'A',
  placedNow: 20,
  endedNow: 0,
  outcomeCounts: {},
  revenueNow: 1000,
  revenuePrior: 1000,
  unitsNow: 30,
  stock: 300,
  ...overrides,
});

describe('classifyProblemProduct', () => {
  it('should return no reason when the item sells well and holds normal stock', () => {
    expect(classifyProblemProduct(stats(), THRESHOLDS)).toEqual([]);
  });

  it('should flag high cancel or return when 10% or more of at least 10 orders ended', () => {
    const row = stats({
      placedNow: 10,
      endedNow: 1,
      outcomeCounts: { failed_delivery: 1 },
    });
    expect(classifyProblemProduct(row, THRESHOLDS)).toContain(
      'high_cancel_return',
    );
  });

  it('should not flag cancel or return below 10%', () => {
    const row = stats({
      placedNow: 20,
      endedNow: 1,
      outcomeCounts: { buyer_cancel: 1 },
    });
    expect(classifyProblemProduct(row, THRESHOLDS)).not.toContain(
      'high_cancel_return',
    );
  });

  it('should not flag cancel or return with fewer than 10 orders, even at 100%', () => {
    const row = stats({
      placedNow: 3,
      endedNow: 3,
      outcomeCounts: { return_refund: 3 },
    });
    expect(classifyProblemProduct(row, THRESHOLDS)).not.toContain(
      'high_cancel_return',
    );
  });

  it('should flag a sharp drop when revenue is 30% or more below the prior window', () => {
    expect(
      classifyProblemProduct(
        stats({ revenueNow: 700, revenuePrior: 1000 }),
        THRESHOLDS,
      ),
    ).toContain('sharp_drop');
  });

  it('should not flag a drop of less than 30%', () => {
    expect(
      classifyProblemProduct(
        stats({ revenueNow: 701, revenuePrior: 1000 }),
        THRESHOLDS,
      ),
    ).not.toContain('sharp_drop');
  });

  it('should not flag a drop when the prior window had no revenue', () => {
    expect(
      classifyProblemProduct(
        stats({ revenueNow: 0, revenuePrior: 0, unitsNow: 0, stock: 0 }),
        THRESHOLDS,
      ),
    ).not.toContain('sharp_drop');
  });

  it('should flag out of stock when stock is zero and the item sold in the window', () => {
    expect(
      classifyProblemProduct(stats({ stock: 0, unitsNow: 4 }), THRESHOLDS),
    ).toContain('out_of_stock');
  });

  it('should flag out of stock when stock is below zero and the item sold', () => {
    expect(
      classifyProblemProduct(stats({ stock: -2, unitsNow: 4 }), THRESHOLDS),
    ).toContain('out_of_stock');
  });

  it('should not flag out of stock when nothing sold in the window', () => {
    expect(
      classifyProblemProduct(
        stats({ stock: 0, unitsNow: 0, revenueNow: 0 }),
        THRESHOLDS,
      ),
    ).not.toContain('out_of_stock');
  });

  it('should flag nearly out when stock covers 7 days or less of sales', () => {
    // 30 units in 30 days = 1 a day; 7 units left is exactly 7 days.
    expect(
      classifyProblemProduct(stats({ stock: 7, unitsNow: 30 }), THRESHOLDS),
    ).toContain('nearly_out');
  });

  it('should not flag nearly out when stock covers more than 7 days', () => {
    expect(
      classifyProblemProduct(stats({ stock: 8, unitsNow: 30 }), THRESHOLDS),
    ).not.toContain('nearly_out');
  });

  it('should not flag nearly out when nothing sold in the window', () => {
    expect(
      classifyProblemProduct(
        stats({ stock: 2, unitsNow: 0, revenueNow: 0 }),
        THRESHOLDS,
      ),
    ).not.toContain('nearly_out');
  });

  it('should give every reason that holds', () => {
    const row = stats({
      placedNow: 10,
      endedNow: 5,
      outcomeCounts: { seller_cancel: 5 },
      revenueNow: 100,
      revenuePrior: 1000,
      unitsNow: 30,
      stock: 1,
    });
    expect(classifyProblemProduct(row, THRESHOLDS)).toEqual([
      'high_cancel_return',
      'sharp_drop',
      'nearly_out',
    ]);
  });
});

describe('mainOutcomeOf', () => {
  it('should name the outcome with the most ended orders', () => {
    expect(mainOutcomeOf({ failed_delivery: 3, buyer_cancel: 1 })).toBe(
      'failed_delivery',
    );
  });

  it('should not count valid orders as an outcome', () => {
    expect(mainOutcomeOf({ valid: 9, buyer_cancel: 1 })).toBe('buyer_cancel');
  });

  it('should give null when there are no ended orders', () => {
    expect(mainOutcomeOf({})).toBeNull();
  });

  it('should break a tie by the order of the outcome list', () => {
    expect(mainOutcomeOf({ return_refund: 2, buyer_cancel: 2 })).toBe(
      'buyer_cancel',
    );
  });
});

describe('rankProblemProducts', () => {
  it('should leave out items without a reason', () => {
    const rows = rankProblemProducts(
      [
        stats({ itemId: 'ok' }),
        stats({ itemId: 'bad', stock: 0, unitsNow: 2 }),
      ],
      THRESHOLDS,
    );
    expect(rows.map(row => row.itemId)).toEqual(['bad']);
  });

  it('should put the most reasons first, then the lowest revenue, then name A to Z', () => {
    const rows = rankProblemProducts(
      [
        stats({
          itemId: 'one',
          itemName: 'B',
          stock: 0,
          unitsNow: 2,
          revenueNow: 500,
          revenuePrior: 500,
        }),
        stats({
          itemId: 'two',
          itemName: 'C',
          stock: 0,
          unitsNow: 2,
          revenueNow: 900,
          revenuePrior: 1000,
          placedNow: 10,
          endedNow: 4,
          outcomeCounts: { seller_cancel: 4 },
        }),
        stats({
          itemId: 'three',
          itemName: 'A',
          stock: 0,
          unitsNow: 2,
          revenueNow: 500,
          revenuePrior: 500,
        }),
      ],
      THRESHOLDS,
    );
    expect(rows.map(row => row.itemId)).toEqual(['two', 'three', 'one']);
  });

  it('should set the main outcome and days of cover on each row', () => {
    const [row] = rankProblemProducts(
      [
        stats({
          placedNow: 10,
          endedNow: 2,
          outcomeCounts: { failed_delivery: 2 },
          stock: 15,
          unitsNow: 30,
        }),
      ],
      THRESHOLDS,
    );
    expect(row.mainOutcome).toBe('failed_delivery');
    expect(row.daysOfCover).toBe(15);
  });
});
