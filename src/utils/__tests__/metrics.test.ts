import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES } from '@/constants';
import type { OrderRecord, Unavailable } from '@/types';
import { compareMetrics, computeMetrics, isValidOrder } from '../metrics';
import { SAMPLE_BUSINESS_ID, SAMPLE_ORDERS } from './sample-orders';

const scope = { businessId: SAMPLE_BUSINESS_ID, userId: 'user-lan' };
const lastWeek = { from: '2026-11-10', to: '2026-11-16' };
const thisWeek = { from: '2026-11-17', to: '2026-11-23' };
const unavailable: Unavailable = { value: null, reason: 'notEntered' };

const order = (overrides: Partial<OrderRecord>): OrderRecord => ({
  id: 'order-x',
  businessId: SAMPLE_BUSINESS_ID,
  shopId: 'shop-official',
  date: '2026-11-20',
  status: 'completed',
  lines: [{ quantity: 1, price: 100_000, discount: 0 }],
  ...overrides,
});

describe('sample dataset', () => {
  it('should have every order status, so each rule is exercised', () => {
    const statuses = new Set(SAMPLE_ORDERS.map(item => item.status));
    expect([...statuses].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});

describe('computeMetrics on the sample dataset', () => {
  // Expected numbers written down once, from the sample orders (spec Q-ENG-3).
  it('should give the totals for the whole 14 days', () => {
    expect(
      computeMetrics({
        scope,
        range: { from: '2026-11-10', to: '2026-11-23' },
        orders: SAMPLE_ORDERS,
      }),
    ).toEqual({
      orderCount: 54,
      netRevenue: 14_255_000,
      cost: unavailable,
      profit: unavailable,
    });
  });

  it('should give the totals for each week', () => {
    const metrics = (range: typeof thisWeek) =>
      computeMetrics({ scope, range, orders: SAMPLE_ORDERS });
    expect(metrics(thisWeek)).toMatchObject({
      orderCount: 23,
      netRevenue: 7_816_000,
    });
    expect(metrics(lastWeek)).toMatchObject({
      orderCount: 31,
      netRevenue: 6_439_000,
    });
  });

  it('should count only the selected shops', () => {
    expect(
      computeMetrics({
        scope,
        range: thisWeek,
        shopIds: ['shop-shopee'],
        orders: SAMPLE_ORDERS,
      }),
    ).toMatchObject({ orderCount: 8, netRevenue: 3_189_000 });
  });

  it('should include both ends of the range', () => {
    expect(
      computeMetrics({
        scope,
        range: { from: '2026-11-23', to: '2026-11-23' },
        orders: SAMPLE_ORDERS,
      }),
    ).toMatchObject({ orderCount: 4, netRevenue: 1_081_000 });
  });
});

describe('computeMetrics rules (Q-ENG-4)', () => {
  it('should count cancelled and returned orders but leave them out of net revenue', () => {
    const orders = [
      order({ id: 'a', status: 'completed' }),
      order({ id: 'b', status: 'to_ship' }),
      order({ id: 'c', status: 'shipping' }),
      order({ id: 'd', status: 'cancelled' }),
      order({ id: 'e', status: 'returned' }),
    ];
    expect(computeMetrics({ scope, range: thisWeek, orders })).toMatchObject({
      orderCount: 5,
      netRevenue: 300_000,
    });
  });

  it('should value an order as quantity x price - discount', () => {
    const orders = [
      order({ lines: [{ quantity: 3, price: 129_000, discount: 30_000 }] }),
    ];
    expect(computeMetrics({ scope, range: thisWeek, orders }).netRevenue).toBe(
      357_000,
    );
  });

  it('should sum the lines of an order into its value (Q-ENG-4)', () => {
    const orders = [
      order({
        lines: [
          { quantity: 2, price: 100_000, discount: 10_000 },
          { quantity: 1, price: 45_000, discount: 0 },
        ],
      }),
    ];
    expect(computeMetrics({ scope, range: thisWeek, orders })).toMatchObject({
      orderCount: 1,
      netRevenue: 235_000,
    });
  });

  it('should give not entered orders and revenue when no shop is selected (Q-FLT-3)', () => {
    const metrics = computeMetrics({
      scope,
      range: thisWeek,
      shopIds: [],
      orders: [order({})],
    });
    expect(metrics.orderCount).toEqual(unavailable);
    expect(metrics.netRevenue).toEqual(unavailable);
  });

  it('should give 0 orders, not not-entered, for a selected shop with no orders in range', () => {
    expect(
      computeMetrics({
        scope,
        range: thisWeek,
        shopIds: ['shop-official'],
        orders: [],
      }),
    ).toMatchObject({ orderCount: 0, netRevenue: 0 });
  });

  it('should give 0 orders and 0 revenue for a range with no orders', () => {
    expect(
      computeMetrics({ scope, range: thisWeek, orders: [] }),
    ).toMatchObject({ orderCount: 0, netRevenue: 0 });
  });

  it('should give 0 revenue but a real order count when every order is cancelled or returned', () => {
    const orders = [
      order({ id: 'a', status: 'cancelled' }),
      order({ id: 'b', status: 'returned' }),
    ];
    expect(computeMetrics({ scope, range: thisWeek, orders })).toMatchObject({
      orderCount: 2,
      netRevenue: 0,
    });
  });

  it('should return cost and profit as unavailable, never 0', () => {
    const metrics = computeMetrics({ scope, range: thisWeek, orders: [] });
    expect(metrics.cost).toEqual(unavailable);
    expect(metrics.profit).toEqual(unavailable);
  });

  it('should know which orders are valid', () => {
    expect(
      ORDER_STATUSES.filter(status => isValidOrder(order({ status }))),
    ).toEqual(['to_ship', 'shipping', 'completed']);
  });
});

describe('computeMetrics guards', () => {
  it('should reject a call without a Business scope', () => {
    expect(() =>
      computeMetrics({
        scope: { businessId: '', userId: 'user-lan' },
        range: thisWeek,
        orders: [],
      }),
    ).toThrow();
  });

  it('should reject an order from another Business instead of skipping it', () => {
    const orders = [order({ businessId: 'biz-sac-viet' })];
    expect(() => computeMetrics({ scope, range: thisWeek, orders })).toThrow(
      /another Business/,
    );
  });

  it('should reject an amount that is not whole VND (Q-ENG-7)', () => {
    const orders = [
      order({ lines: [{ quantity: 1, price: 1000.5, discount: 0 }] }),
    ];
    expect(() => computeMetrics({ scope, range: thisWeek, orders })).toThrow(
      RangeError,
    );
  });

  it('should reject a total too large to stay exact', () => {
    const orders = [
      order({
        id: 'a',
        lines: [{ quantity: 1, price: Number.MAX_SAFE_INTEGER, discount: 0 }],
      }),
      order({
        id: 'b',
        lines: [{ quantity: 1, price: Number.MAX_SAFE_INTEGER, discount: 0 }],
      }),
    ];
    expect(() => computeMetrics({ scope, range: thisWeek, orders })).toThrow(
      RangeError,
    );
  });

  it('should reject a range that ends before it starts', () => {
    expect(() =>
      computeMetrics({
        scope,
        range: { from: '2026-11-23', to: '2026-11-17' },
        orders: [],
      }),
    ).toThrow(RangeError);
  });
});

describe('compareMetrics', () => {
  it('should give current, previous and change for every metric', () => {
    const current = computeMetrics({
      scope,
      range: thisWeek,
      orders: SAMPLE_ORDERS,
    });
    const previous = computeMetrics({
      scope,
      range: lastWeek,
      orders: SAMPLE_ORDERS,
    });
    const comparison = compareMetrics(current, previous);

    expect(comparison.orderCount).toMatchObject({
      current: 23,
      previous: 31,
      change: { kind: 'percent', direction: 'down', tone: 'bad' },
    });
    expect(comparison.orderCount.change.value).toBeCloseTo(-0.258, 3);
    expect(comparison.netRevenue).toMatchObject({
      current: 7_816_000,
      previous: 6_439_000,
      change: { kind: 'percent', direction: 'up', tone: 'good' },
    });
    expect(comparison.netRevenue.change.value).toBeCloseTo(0.2139, 4);
  });

  it('should give an unavailable percent when the previous range had no orders', () => {
    const current = computeMetrics({
      scope,
      range: thisWeek,
      orders: [order({})],
    });
    const previous = computeMetrics({ scope, range: lastWeek, orders: [] });
    expect(
      compareMetrics(current, previous).netRevenue.change.value,
    ).toBeNull();
  });

  it('should always compare profit as an amount of money, never a percent (T-29)', () => {
    const withProfit = (profit: number) =>
      ({
        orderCount: 1,
        netRevenue: 1,
        cost: unavailable,
        profit,
      }) as const;
    const comparison = compareMetrics(
      withProfit(-500_000),
      withProfit(2_000_000),
    );
    expect(comparison.profit.change).toEqual({
      kind: 'amount',
      value: -2_500_000,
      direction: 'down',
      tone: 'bad',
    });
  });

  it('should read a rise in cost as bad', () => {
    const withCost = (cost: number) =>
      ({
        orderCount: 1,
        netRevenue: 1,
        cost,
        profit: unavailable,
      }) as const;
    expect(compareMetrics(withCost(120), withCost(100)).cost.change.tone).toBe(
      'bad',
    );
  });

  it('should keep cost and profit unavailable in M1', () => {
    const metrics = computeMetrics({ scope, range: thisWeek, orders: [] });
    const comparison = compareMetrics(metrics, metrics);
    expect(comparison.profit).toEqual({
      current: unavailable,
      previous: unavailable,
      change: {
        kind: 'amount',
        value: null,
        direction: 'flat',
        tone: 'neutral',
      },
    });
  });
});
