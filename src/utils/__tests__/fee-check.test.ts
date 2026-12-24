import { describe, expect, it } from 'vitest';
import { checkFeeDifference } from '../fee-check';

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
