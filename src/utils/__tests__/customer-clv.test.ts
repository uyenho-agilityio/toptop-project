import { describe, expect, it } from 'vitest';
import { estimateClv, type ClvOrder } from '../customer-clv';

// Expected values are worked out by hand (T-151, spec m4-customers Q-CUS-6, design round 3 option B).
// Times are Vietnam time (+07:00). A year is 365 days.
// Lifetime per buyer = last valid order minus first, averaged over buyers with two or more valid
// orders. Orders per buyer per year = (valid orders / buyers) / span in years, where the span is
// the keyed span: first valid order to the end of the period.

const PERIOD_END = new Date('2026-06-30T00:00:00+07:00');

const order = (buyerKey: string, day: string, value: number): ClvOrder => ({
  buyerKey,
  orderTime: new Date(`${day}T00:00:00+07:00`),
  value,
});

describe('estimateClv', () => {
  // Buyer X: Jan 10 and Apr 10 (90 days). Buyer Y: Feb 1 only. Buyer Z: Mar 1 and Jun 1 (92 days).
  // Valid orders 5, net revenue 800, so the average order value is 160.
  // Buyers 3. Keyed span: Jan 10 to Jun 30 = 171 days.
  // Lifetime: average of 90 and 92 = 91 days.
  // CLV = 160 x (5 / 3) x 91 / 171 = 72800 / 513, about 141.9103.
  const orders: ClvOrder[] = [
    order('k-x', '2026-01-10', 100),
    order('k-x', '2026-04-10', 300),
    order('k-y', '2026-02-01', 200),
    order('k-z', '2026-03-01', 100),
    order('k-z', '2026-06-01', 100),
  ];

  it('should estimate the CLV from the observed buyers and show its inputs', () => {
    const result = estimateClv(orders, PERIOD_END);
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.value).toBeCloseTo(141.9103, 3);
    expect(result.inputs.averageOrderValue).toBe(160);
    expect(result.inputs.buyers).toBe(3);
    expect(result.inputs.keyedDays).toBe(171);
    expect(result.inputs.lifetimeYears).toBeCloseTo(91 / 365, 6);
    expect(result.inputs.ordersPerBuyerPerYear).toBeCloseTo(
      (5 / 3) * (365 / 171),
      6,
    );
  });

  it('should show not available yet when the keyed span is under 90 days', () => {
    const recent = [
      order('k-a', '2026-06-01', 100),
      order('k-a', '2026-06-20', 100),
    ];
    expect(estimateClv(recent, PERIOD_END)).toEqual({
      available: false,
      reason: 'short-history',
      keyedDays: 29,
    });
  });

  it('should show the estimate at exactly 90 keyed days', () => {
    // Buyer A: Apr 1 and Jun 1 (61 days). Keyed span: Apr 1 to Jun 30 = 90 days.
    const edge = [
      order('k-a', '2026-04-01', 100),
      order('k-a', '2026-06-01', 100),
    ];
    const result = estimateClv(edge, PERIOD_END);
    expect(result.available).toBe(true);
  });

  it('should show not available yet when no buyer has two valid orders', () => {
    const once = [
      order('k-a', '2026-01-10', 100),
      order('k-b', '2026-02-10', 100),
    ];
    expect(estimateClv(once, PERIOD_END)).toEqual({
      available: false,
      reason: 'no-repeat-buyers',
      keyedDays: 171,
    });
  });

  it('should show not available yet when there are no orders', () => {
    expect(estimateClv([], PERIOD_END)).toEqual({
      available: false,
      reason: 'short-history',
      keyedDays: 0,
    });
  });
});
