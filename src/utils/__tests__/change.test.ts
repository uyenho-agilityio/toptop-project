import { describe, expect, it } from 'vitest';
import { computeChange } from '../change';

const unavailable = { value: null, reason: 'notEntered' } as const;

describe('computeChange: percent', () => {
  it('should return the change as a ratio with its direction and tone', () => {
    expect(
      computeChange({ current: 120, previous: 100, kind: 'percent' }),
    ).toEqual({ kind: 'percent', value: 0.2, direction: 'up', tone: 'good' });
    expect(
      computeChange({ current: 75, previous: 100, kind: 'percent' }),
    ).toEqual({
      kind: 'percent',
      value: -0.25,
      direction: 'down',
      tone: 'bad',
    });
  });

  it('should be flat under 0.05%', () => {
    expect(
      computeChange({ current: 10_004, previous: 10_000, kind: 'percent' })
        .direction,
    ).toBe('flat');
    expect(
      computeChange({ current: 10_005, previous: 10_000, kind: 'percent' })
        .direction,
    ).toBe('up');
  });

  it('should be unavailable, not infinity, when the previous value is 0', () => {
    expect(
      computeChange({ current: 500, previous: 0, kind: 'percent' }),
    ).toEqual({
      kind: 'percent',
      value: null,
      direction: 'flat',
      tone: 'neutral',
    });
  });
});

describe('computeChange: amount', () => {
  it('should return the difference in VND', () => {
    expect(
      computeChange({ current: -2_000_000, previous: 500_000, kind: 'amount' }),
    ).toEqual({
      kind: 'amount',
      value: -2_500_000,
      direction: 'down',
      tone: 'bad',
    });
  });

  it('should read a deeper loss as a fall, where a percent would show a rise (T-29)', () => {
    const previous = -1_000_000;
    const current = -2_000_000;

    expect(computeChange({ current, previous, kind: 'amount' })).toEqual({
      kind: 'amount',
      value: -1_000_000,
      direction: 'down',
      tone: 'bad',
    });
    // Why profit is never a percent: the same loss reads as +100%, up and good.
    expect(computeChange({ current, previous, kind: 'percent' })).toEqual({
      kind: 'percent',
      value: 1,
      direction: 'up',
      tone: 'good',
    });
  });

  it('should give a change from a previous 0, unlike a percent', () => {
    expect(
      computeChange({ current: 300, previous: 0, kind: 'amount' }).value,
    ).toBe(300);
  });

  it('should be flat under 1 VND', () => {
    expect(
      computeChange({ current: 1000.5, previous: 1000, kind: 'amount' })
        .direction,
    ).toBe('flat');
  });
});

describe('computeChange: points', () => {
  it('should compare two rates in percentage points', () => {
    const change = computeChange({
      current: 0.12,
      previous: 0.1,
      kind: 'points',
    });
    expect(change.value).toBeCloseTo(2);
    expect(change.direction).toBe('up');
  });

  it('should be flat under 0.05 points', () => {
    expect(
      computeChange({ current: 0.1004, previous: 0.1, kind: 'points' })
        .direction,
    ).toBe('flat');
  });
});

describe('computeChange: tone and missing values', () => {
  it('should read a rise as bad when the metric is inverse (cost)', () => {
    expect(
      computeChange({
        current: 120,
        previous: 100,
        kind: 'percent',
        isInverse: true,
      }).tone,
    ).toBe('bad');
    expect(
      computeChange({
        current: 80,
        previous: 100,
        kind: 'percent',
        isInverse: true,
      }).tone,
    ).toBe('good');
  });

  it('should be neutral when flat', () => {
    expect(
      computeChange({ current: 100, previous: 100, kind: 'amount' }).tone,
    ).toBe('neutral');
  });

  it('should be unavailable when either value is unavailable', () => {
    const expected = {
      kind: 'amount',
      value: null,
      direction: 'flat',
      tone: 'neutral',
    };
    expect(
      computeChange({ current: unavailable, previous: 10, kind: 'amount' }),
    ).toEqual(expected);
    expect(
      computeChange({ current: 10, previous: unavailable, kind: 'amount' }),
    ).toEqual(expected);
  });
});
