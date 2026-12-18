import { describe, expect, it } from 'vitest';
import { computeOrderCosts, splitByLine } from '../order-cost';

// Hand-worked examples (spec m4-profit-engine.md, Q-PRF-2, Q-PRF-3).
// Settlement fees are signed as the platform reports them: a fee is negative.

const settledOrder = {
  value: 1_000_000,
  lineValues: [1_000_000],
  manual: false,
};

describe('computeOrderCosts', () => {
  it('should use the settlement platform fee as an actual cost', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: {
        platformFee: -150_000,
        transactionFee: -30_000,
        shippingFee: -20_000,
        withheldTax: -5_000,
      },
      affiliate: null,
      rates: null,
    });

    expect(result.platformFee).toEqual({ value: 150_000, basis: 'actual' });
  });

  it('should estimate the platform fee from the total rate when there is no settlement', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: {
        totalRate: 0.21,
        split: null,
        shippingPerOrder: null,
        packagingPerOrder: null,
      },
    });

    // 1,000,000 x 21% = 210,000 (hand-worked).
    expect(result.platformFee).toEqual({ value: 210_000, basis: 'estimated' });
  });

  it('should estimate the transaction fee as rate x value plus the fixed amount, when the split is entered', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: {
        totalRate: 0.21,
        split: {
          platformFeeRate: 0.1,
          transactionFeeRate: 0.05,
          transactionFeeFixed: 3_000,
          otherFeeRate: 0.02,
        },
        shippingPerOrder: null,
        packagingPerOrder: null,
      },
    });

    // The split wins over the total. Platform fee = 10% + other fees 2% = 120,000 (other fees are
    // counted in the platform fee line, an assumption to confirm). Transaction fee = 5% + 3,000 = 53,000.
    expect(result.platformFee).toEqual({ value: 120_000, basis: 'estimated' });
    expect(result.transactionFee).toEqual({
      value: 53_000,
      basis: 'estimated',
    });
  });
});

describe('computeOrderCosts affiliate and withheld tax', () => {
  it('should use the affiliate commission from the affiliate file as an actual cost', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: { commissionActual: 40_000 },
      rates: null,
    });

    expect(result.affiliate).toEqual({ value: 40_000, basis: 'actual' });
  });
});

describe('computeOrderCosts settlement shipping and withheld tax', () => {
  it('should keep the platform-withheld tax and the seller-paid shipping as separate actual lines', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: {
        platformFee: -150_000,
        transactionFee: -30_000,
        shippingFee: -20_000,
        withheldTax: -5_000,
      },
      affiliate: null,
      rates: null,
    });

    expect(result.withheldTax).toEqual({ value: 5_000, basis: 'actual' });
    expect(result.shipping).toEqual({ value: 20_000, basis: 'actual' });
  });
});

describe('computeOrderCosts missing inputs', () => {
  it('should return not available, never 0, when there is neither a settlement nor a rate', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: null,
    });

    expect(result.platformFee).toEqual({ value: null, reason: 'notEntered' });
  });
});

describe('splitByLine', () => {
  it('should split an order cost over its lines by line value, the remainder going to the last line', () => {
    // Hand-worked: 10 VND over lines of 1, 1 and 1: 3 + 3 + 4 (the remainder goes to the last line).
    expect(splitByLine(10, [1, 1, 1])).toEqual([3, 3, 4]);
    // Hand-worked: 100,000 over lines of 600,000 and 400,000: 60,000 and 40,000.
    expect(splitByLine(100_000, [600_000, 400_000])).toEqual([60_000, 40_000]);
  });
});

describe('computeOrderCosts manual orders', () => {
  it('should use estimates only for a manually entered order, even when a settlement exists', () => {
    const result = computeOrderCosts({
      order: { ...settledOrder, manual: true },
      settlement: {
        platformFee: -150_000,
        transactionFee: -30_000,
        shippingFee: -20_000,
        withheldTax: -5_000,
      },
      affiliate: null,
      rates: {
        totalRate: 0.1,
        split: null,
        shippingPerOrder: null,
        packagingPerOrder: null,
      },
    });

    // A manual order has no actual fees: 1,000,000 x 10% = 100,000 (hand-worked).
    expect(result.platformFee).toEqual({ value: 100_000, basis: 'estimated' });
  });
});

describe('computeOrderCosts packaging', () => {
  it('should estimate packaging as the configured amount per order, and not available when not entered', () => {
    const entered = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: {
        totalRate: null,
        split: null,
        shippingPerOrder: null,
        packagingPerOrder: 5_000,
      },
    });
    const notEntered = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: null,
    });

    expect(entered.packaging).toEqual({ value: 5_000, basis: 'estimated' });
    expect(notEntered.packaging).toEqual({ value: null, reason: 'notEntered' });
  });
});

// Cost of goods of an order (T-27, spec m4-profit-engine Q-PRF-4): the sum of its units' lot
// costs, passed through as an actual cost; a missing cost is "no cost", never 0.
describe('computeOrderCosts cost of goods', () => {
  it('should pass the order cost of goods through as an actual cost', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: null,
      costOfGoods: { value: 5_300_000, basis: 'actual' },
    });

    expect(result.costOfGoods).toEqual({ value: 5_300_000, basis: 'actual' });
  });

  it('should report no cost when the order cost of goods is not known', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: null,
      costOfGoods: { value: null, reason: 'noCost' },
    });

    expect(result.costOfGoods).toEqual({ value: null, reason: 'noCost' });
  });

  it('should report no cost when no cost of goods was given', () => {
    const result = computeOrderCosts({
      order: settledOrder,
      settlement: null,
      affiliate: null,
      rates: null,
    });

    expect(result.costOfGoods).toEqual({ value: null, reason: 'noCost' });
  });
});
