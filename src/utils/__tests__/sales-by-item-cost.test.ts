import { describe, expect, it } from 'vitest';
import { itemProfit } from '../sales-by-item';

// Hand-worked example (spec m4-sales.md, Q-SAL-4).
// Net profit = revenue − platform fee − transaction fee − shipping − packaging −
// affiliate − cost of goods − return cost − ad spend. Margin = net profit / revenue.
// Ad spend is "not available yet" until an ads file names the product (Q-PRF-11),
// so the profit is labelled "before ads".

describe('itemProfit', () => {
  it('should subtract every cost from revenue and give the margin', () => {
    const result = itemProfit({
      revenue: 1_000_000,
      platformFee: 150_000,
      transactionFee: 30_000,
      shipping: 20_000,
      packaging: 0,
      affiliate: 0,
      costOfGoods: 400_000,
      returnCost: 50_000,
    });

    expect(result).toEqual({
      profit: 350_000,
      margin: 0.35,
      beforeAds: true,
    });
  });

  it('should give no profit when the cost of goods is not known', () => {
    const result = itemProfit({
      revenue: 1_000_000,
      platformFee: 150_000,
      transactionFee: 30_000,
      shipping: 20_000,
      packaging: 0,
      affiliate: 0,
      costOfGoods: null,
      returnCost: 0,
    });

    expect(result).toEqual({
      profit: null,
      margin: null,
      beforeAds: true,
      reason: 'noCost',
    });
  });
});
