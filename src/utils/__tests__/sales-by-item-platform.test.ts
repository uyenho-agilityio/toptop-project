import { describe, expect, it } from 'vitest';
import { platformComparison } from '../sales-by-item';

// Hand-worked example (spec m4-sales.md, Q-SAL-5). Rates are over orders and revenue.
// The table is shown only with two or more platforms.

const tiktok = {
  platform: 'TikTok Shop',
  revenue: 10_000_000,
  orders: 20,
  cancelled: 2,
  returned: 1,
  failedDelivery: 1,
  platformFees: 2_000_000,
  costOfGoods: 5_000_000,
  returnCost: 500_000,
};

const shopee = {
  platform: 'Shopee',
  revenue: 4_000_000,
  orders: 10,
  cancelled: 0,
  returned: 0,
  failedDelivery: 0,
  platformFees: 800_000,
  costOfGoods: 2_000_000,
  returnCost: 0,
};

describe('platformComparison', () => {
  it('should give the rates and contribution profit of each platform', () => {
    const rows = platformComparison([tiktok, shopee]);

    expect(rows[0]).toEqual({
      platform: 'TikTok Shop',
      revenue: 10_000_000,
      orders: 20,
      averageOrderValue: 500_000,
      cancelRate: 0.1,
      returnRate: 0.05,
      failedDeliveryRate: 0.05,
      feeRate: 0.2,
      costOfGoodsRate: 0.5,
      contributionProfit: 2_500_000,
      contributionMargin: 0.25,
    });
  });

  it('should show no comparison with one platform', () => {
    expect(platformComparison([tiktok])).toEqual([]);
  });
});
