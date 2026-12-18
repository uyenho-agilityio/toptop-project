import { describe, expect, it } from 'vitest';
import { costSettingSchema } from '../cost-setting';

// Rates are fractions of the order value: 21% is 0.21 (Q-PRF-3).
const empty = {
  platform: 'tiktok_shop',
  totalRate: null,
  split: null,
  shippingPerOrder: null,
  packagingPerOrder: null,
};

const split = {
  platformFeeRate: 0.1,
  transactionFeeRate: 0.05,
  transactionFeeFixed: 3000,
  otherFeeRate: 0.02,
};

describe('costSettingSchema', () => {
  it('should accept a setting with nothing entered, because nothing is pre-filled', () => {
    expect(costSettingSchema.safeParse(empty).success).toBe(true);
  });

  it('should accept one total fee rate, and a split with whole-VND fixed amounts', () => {
    expect(
      costSettingSchema.safeParse({ ...empty, totalRate: 0.21 }).success,
    ).toBe(true);
    expect(costSettingSchema.safeParse({ ...empty, split }).success).toBe(true);
  });

  it('should refuse a rate above 100% or below 0%', () => {
    expect(
      costSettingSchema.safeParse({ ...empty, totalRate: 1.5 }).success,
    ).toBe(false);
    expect(
      costSettingSchema.safeParse({ ...empty, totalRate: -0.1 }).success,
    ).toBe(false);
  });

  it('should refuse a fractional or negative fixed amount and a shipping cost with decimals', () => {
    expect(
      costSettingSchema.safeParse({
        ...empty,
        split: { ...split, transactionFeeFixed: 2.5 },
      }).success,
    ).toBe(false);
    expect(
      costSettingSchema.safeParse({ ...empty, shippingPerOrder: -1 }).success,
    ).toBe(false);
    expect(
      costSettingSchema.safeParse({ ...empty, packagingPerOrder: 1.5 }).success,
    ).toBe(false);
  });

  it('should refuse a platform outside the connectable list', () => {
    expect(
      costSettingSchema.safeParse({ ...empty, platform: 'lazada' }).success,
    ).toBe(false);
  });
});
