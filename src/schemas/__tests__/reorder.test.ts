import { describe, expect, it } from 'vitest';
import { reorderWindowInputSchema } from '../reorder';

// The reorder point window (T-69, spec m3-inventory Q-ROP-1): only 7, 14, 30, 60 or 90 days.
describe('reorderWindowInputSchema', () => {
  it('should accept each day count in the list', () => {
    for (const windowDays of [7, 14, 30, 60, 90])
      expect(reorderWindowInputSchema.safeParse({ windowDays }).success).toBe(
        true,
      );
  });

  it('should refuse a day count outside the list', () => {
    expect(reorderWindowInputSchema.safeParse({ windowDays: 45 }).success).toBe(
      false,
    );
  });

  it('should refuse a missing or non-number day count', () => {
    expect(reorderWindowInputSchema.safeParse({}).success).toBe(false);
    expect(
      reorderWindowInputSchema.safeParse({ windowDays: '30' }).success,
    ).toBe(false);
  });
});
