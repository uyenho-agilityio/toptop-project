import { describe, expect, it } from 'vitest';
import { costOfLeaving } from '../stock-cost';

describe('costOfLeaving', () => {
  it('should round half up when units leave one at a time', () => {
    expect(costOfLeaving(1_000_000, 3, 1)).toBe(333_333);
    expect(costOfLeaving(666_667, 2, 1)).toBe(333_334);
  });

  it('should give the exact remainder when the last units leave', () => {
    expect(costOfLeaving(333_333, 1, 1)).toBe(333_333);
  });

  it('should keep the total exact across all units', () => {
    let value = 1_000_000;
    let onHand = 3;
    let total = 0;
    while (onHand > 0) {
      const cost = costOfLeaving(value, onHand, 1);
      total += cost;
      value -= cost;
      onHand -= 1;
    }
    expect(total).toBe(1_000_000);
    expect(value).toBe(0);
  });

  it('should take the whole value when everything leaves', () => {
    expect(costOfLeaving(500_000, 4, 4)).toBe(500_000);
  });

  it('should stay exact for large values', () => {
    expect(costOfLeaving(9_000_000_000_000, 7, 3)).toBe(3_857_142_857_143);
  });
});
