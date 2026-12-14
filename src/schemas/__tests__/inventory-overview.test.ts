import { describe, expect, it } from 'vitest';
import { bulkOpeningCountInputSchema } from '../inventory-overview';

const SKU_ID = '5f3c3e4a-8b1c-4d2e-9a7f-1234567890ab';

describe('bulkOpeningCountInputSchema', () => {
  it('should accept a list of items with a whole count of 0 or more', () => {
    const parsed = bulkOpeningCountInputSchema.parse({
      lines: [
        { skuId: SKU_ID, quantity: 0 },
        { skuId: SKU_ID, quantity: 12 },
      ],
    });

    expect(parsed.lines).toHaveLength(2);
  });

  it('should refuse a negative, fractional or missing count', () => {
    expect(
      bulkOpeningCountInputSchema.safeParse({
        lines: [{ skuId: SKU_ID, quantity: -1 }],
      }).success,
    ).toBe(false);
    expect(
      bulkOpeningCountInputSchema.safeParse({
        lines: [{ skuId: SKU_ID, quantity: 1.5 }],
      }).success,
    ).toBe(false);
    expect(
      bulkOpeningCountInputSchema.safeParse({ lines: [{ skuId: SKU_ID }] })
        .success,
    ).toBe(false);
  });

  it('should refuse an empty list and a skuId that is not an id', () => {
    expect(bulkOpeningCountInputSchema.safeParse({ lines: [] }).success).toBe(
      false,
    );
    expect(
      bulkOpeningCountInputSchema.safeParse({
        lines: [{ skuId: 'abc', quantity: 1 }],
      }).success,
    ).toBe(false);
  });
});
