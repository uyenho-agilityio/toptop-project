import { describe, expect, it } from 'vitest';
import { checkFeeDifference, checkShippingFee } from '../fee-check';

// The fee check (T-144, spec m4-finance Q-FEE-2). An order is flagged when its actual fees
// differ from the expected fees by more than 2 percentage points of the order value AND more
// than 5,000 VND. The tolerances come from the thresholds table; these tests pass them in.

const TOLERANCE = { tolerancePoints: 0.02, toleranceVnd: 5000 };

describe('checkFeeDifference', () => {
  it('should flag an order when the fee difference is over both tolerances', () => {
    // Order value 1,000,000 VND. Expected fees 200,000, actual 240,000: 4 points and 40,000 VND.
    const result = checkFeeDifference({
      ...TOLERANCE,
      orderValue: 1_000_000,
      lines: [{ name: 'platform', expected: 200_000, actual: 240_000 }],
    });

    expect(result.flagged).toBe(true);
  });
});

describe('checkShippingFee', () => {
  it('should flag a delivered order whose seller shipping fee is over the rate by more than 5,000 VND', () => {
    // Configured rate 20,000 VND. Charged 32,000: 12,000 VND over, and the charged weight is shown.
    const result = checkShippingFee({
      ...TOLERANCE,
      charged: 32_000,
      rate: 20_000,
      weightKg: 1.5,
    });

    expect(result).toEqual({
      flagged: true,
      excess: 12_000,
      weightKg: 1.5,
    });
  });
});

describe('checkFeeDifference at the VND limit', () => {
  it('should not flag a fee difference of exactly 5,000 VND', () => {
    // Order 100,000 VND: 5,000 is 5 points (over 2) but exactly 5,000 VND, not over it.
    const result = checkFeeDifference({
      ...TOLERANCE,
      orderValue: 100_000,
      lines: [{ name: 'platform', expected: 10_000, actual: 15_000 }],
    });

    expect(result.flagged).toBe(false);
  });
});

describe('checkShippingFee at the VND limit', () => {
  it('should not flag a shipping excess of exactly 5,000 VND', () => {
    const result = checkShippingFee({
      ...TOLERANCE,
      charged: 25_000,
      rate: 20_000,
      weightKg: null,
    });

    expect(result.flagged).toBe(false);
  });
});

describe('checkFeeDifference limits', () => {
  it('should not flag when only the percentage points are over the limit', () => {
    // Order 100,000 VND. Difference 4,000: 4 points, but under 5,000 VND.
    const result = checkFeeDifference({
      ...TOLERANCE,
      orderValue: 100_000,
      lines: [{ name: 'platform', expected: 10_000, actual: 14_000 }],
    });

    expect(result.flagged).toBe(false);
  });

  it('should not flag when only the VND amount is over the limit', () => {
    // Order 10,000,000 VND. Difference 60,000: over 5,000 VND, but only 0.6 points.
    const result = checkFeeDifference({
      ...TOLERANCE,
      orderValue: 10_000_000,
      lines: [{ name: 'platform', expected: 2_000_000, actual: 2_060_000 }],
    });

    expect(result.flagged).toBe(false);
  });

  it('should not flag a difference exactly at 2 points', () => {
    // Order 1,000,000 VND. Difference 20,000 is exactly 2 points: not over the limit.
    const result = checkFeeDifference({
      ...TOLERANCE,
      orderValue: 1_000_000,
      lines: [{ name: 'platform', expected: 200_000, actual: 220_000 }],
    });

    expect(result.flagged).toBe(false);
  });
});
