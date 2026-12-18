import { describe, expect, it } from 'vitest';
import { costMethodSchema } from '../cost-method';

// Spec m4-profit-engine, Q-PRF-4 (T-27): cost-method setting per Business. The first option
// is lot cost; more options are added later by industry.

describe('costMethodSchema', () => {
  it('should accept the lot cost method', () => {
    expect(costMethodSchema.safeParse({ method: 'lot_cost' }).success).toBe(
      true,
    );
  });

  it('should reject an unknown cost method', () => {
    expect(costMethodSchema.safeParse({ method: 'average' }).success).toBe(
      false,
    );
  });

  it('should reject a missing method', () => {
    expect(costMethodSchema.safeParse({}).success).toBe(false);
  });
});
