import { describe, expect, it } from 'vitest';
import { lotOutflowValue, shortfallValue } from '../cost-of-goods';

// Spec m4-profit-engine.md, Q-PRF-4 (T-27): each unit sold costs what its lot cost.

describe('lotOutflowValue', () => {
  it('should value each piece at its own lot cost', () => {
    const pieces = [
      { quantity: 10, unitCost: 500_000 },
      { quantity: 5, unitCost: 600_000 },
    ];

    expect(lotOutflowValue(pieces)).toBe(8_000_000);
  });

  it('should round the total to whole VND', () => {
    const pieces = [{ quantity: 3, unitCost: 1_000.5 }];

    expect(lotOutflowValue(pieces)).toBe(3_002);
  });

  it('should return null when any piece has no lot cost', () => {
    const pieces = [
      { quantity: 10, unitCost: 500_000 },
      { quantity: 5, unitCost: null },
    ];

    expect(lotOutflowValue(pieces)).toBeNull();
  });

  it('should return 0 when nothing leaves stock', () => {
    expect(lotOutflowValue([])).toBe(0);
  });
});

// Spec m3-suppliers, P-VAL-2 and P-VAL-4 (T-27): units with no lot stock, and count
// differences, are priced at the latest receipt lot cost.
describe('shortfallValue', () => {
  it('should price missing units at the latest receipt lot cost', () => {
    expect(shortfallValue(4, 600_000)).toBe(2_400_000);
  });

  it('should return null when the latest lot has no cost', () => {
    expect(shortfallValue(4, null)).toBeNull();
  });

  it('should return 0 when there is no difference', () => {
    expect(shortfallValue(0, 600_000)).toBe(0);
  });
});
