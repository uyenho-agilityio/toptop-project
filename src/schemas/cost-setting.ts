import { z } from 'zod';

// Estimate rates per platform, entered by the Admin in Finance > Cost settings (Q-PRF-3).
// A rate is a fraction of the order value: 21% is 0.21. Nothing is pre-filled.
const rate = z.number().min(0).max(1);
const wholeVnd = z.number().int().min(0);

export const costSplitSchema = z.object({
  platformFeeRate: rate,
  transactionFeeRate: rate,
  transactionFeeFixed: wholeVnd,
  otherFeeRate: rate,
});

export const costSettingSchema = z.object({
  platform: z.enum(['tiktok_shop', 'shopee']),
  totalRate: rate.nullable(),
  split: costSplitSchema.nullable(),
  shippingPerOrder: wholeVnd.nullable(),
  packagingPerOrder: wholeVnd.nullable(),
});

export type CostSetting = z.infer<typeof costSettingSchema>;
export type CostSplitSetting = z.infer<typeof costSplitSchema>;
