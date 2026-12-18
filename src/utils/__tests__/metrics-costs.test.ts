import { describe, expect, it } from 'vitest';
import type { OrderRecord } from '@/types';
import {
  computeVariableCosts,
  sumVariableCosts,
  type OrderCostFacts,
} from '../metrics';

// Variable cost totals of the engine (T-26, spec m4-profit-engine Q-PRF-1, Q-PRF-2). Hand-worked:
// order 1 is settled (actual fees) and has rates for packaging; order 2 is not settled and
// uses its rates (21% platform fee, 15,000 shipping, 5,000 packaging); order 3 is cancelled.

const BUSINESS = 'biz-a';
const scope = { businessId: BUSINESS, userId: 'user-a' };
const range = { from: '2026-12-01', to: '2026-12-31' };

const orders: OrderRecord[] = [
  {
    id: 'o1',
    businessId: BUSINESS,
    shopId: 'shop-1',
    date: '2026-12-05',
    status: 'completed',
    lines: [{ quantity: 1, price: 1_000_000, discount: 0 }],
  },
  {
    id: 'o2',
    businessId: BUSINESS,
    shopId: 'shop-1',
    date: '2026-12-06',
    status: 'completed',
    lines: [{ quantity: 1, price: 500_000, discount: 0 }],
  },
  {
    id: 'o3',
    businessId: BUSINESS,
    shopId: 'shop-1',
    date: '2026-12-07',
    status: 'cancelled',
    lines: [{ quantity: 1, price: 900_000, discount: 0 }],
  },
];

const costFacts: OrderCostFacts[] = [
  {
    orderId: 'o1',
    manual: false,
    settlement: {
      platformFee: -150_000,
      transactionFee: -30_000,
      shippingFee: -20_000,
      withheldTax: -5_000,
    },
    affiliate: { commissionActual: 40_000 },
    rates: {
      totalRate: 0.21,
      split: null,
      shippingPerOrder: null,
      packagingPerOrder: 5_000,
    },
  },
  {
    orderId: 'o2',
    manual: false,
    settlement: null,
    affiliate: null,
    rates: {
      totalRate: 0.21,
      split: null,
      shippingPerOrder: 15_000,
      packagingPerOrder: 5_000,
    },
  },
  {
    orderId: 'o3',
    manual: false,
    settlement: null,
    affiliate: null,
    rates: null,
  },
];

describe('computeVariableCosts', () => {
  it('should total each cost over the valid orders, with its estimated part', () => {
    const totals = computeVariableCosts({ scope, range, orders, costFacts });

    // Platform fee: 150,000 actual + 105,000 estimated (500,000 x 21%).
    expect(totals.platformFee).toEqual({ value: 255_000, estimated: 105_000 });
    // Shipping: 20,000 actual + 15,000 estimated.
    expect(totals.shipping).toEqual({ value: 35_000, estimated: 15_000 });
    // Packaging: 5,000 + 5,000, both estimated.
    expect(totals.packaging).toEqual({ value: 10_000, estimated: 10_000 });
    // Affiliate: 40,000 actual; the order without affiliate adds a real 0.
    expect(totals.affiliate).toEqual({ value: 40_000, estimated: 0 });
  });

  it('should give not available, never 0, when one order lacks the cost', () => {
    const totals = computeVariableCosts({ scope, range, orders, costFacts });

    // Order 2 has no settlement and no transaction fee rate: the total is not available.
    expect(totals.transactionFee).toEqual({
      value: null,
      reason: 'notEntered',
    });
    // Order 2 has no settlement, so its withheld tax is not synced yet.
    expect(totals.withheldTax).toEqual({ value: null, reason: 'notSynced' });
  });
});

describe('sumVariableCosts', () => {
  it('should add the variable costs into one total with its estimated part', () => {
    const total = sumVariableCosts({
      platformFee: { value: 255_000, estimated: 105_000 },
      transactionFee: { value: 30_000, estimated: 0 },
      shipping: { value: 35_000, estimated: 15_000 },
      packaging: { value: 10_000, estimated: 10_000 },
      affiliate: { value: 40_000, estimated: 0 },
      withheldTax: { value: 5_000, estimated: 0 },
      costOfGoods: { value: 0, estimated: 0 },
    });

    // Hand-worked: 255,000 + 30,000 + 35,000 + 10,000 + 40,000 + 5,000 = 375,000; estimated 130,000.
    expect(total).toEqual({ value: 375_000, estimated: 130_000 });
  });

  it('should be not available, with the first reason, when one cost is not available', () => {
    const total = sumVariableCosts({
      platformFee: { value: 255_000, estimated: 105_000 },
      transactionFee: { value: null, reason: 'notEntered' },
      shipping: { value: 35_000, estimated: 15_000 },
      packaging: { value: 10_000, estimated: 10_000 },
      affiliate: { value: 40_000, estimated: 0 },
      withheldTax: { value: null, reason: 'notSynced' },
      costOfGoods: { value: 0, estimated: 0 },
    });

    expect(total).toEqual({ value: null, reason: 'notEntered' });
  });
});
