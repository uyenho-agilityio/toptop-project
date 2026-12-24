import { describe, expect, it } from 'vitest';
import {
  claimStartOf,
  deadlineOf,
  hoursLeft,
  isDueSoon,
} from '../claim-deadline';

// The claim deadline (T-143, spec m4-sales Q-CLM-1 and Q-CLM-2). The start is the order's
// Cancelled Time (the file's returned or cancelled time); without it, the order time. The
// deadline is the start plus the Response window in hours.

describe('claimStartOf', () => {
  it('should read the Cancelled Time of the file when it is set', () => {
    const start = claimStartOf(
      { 'Cancelled Time': '2026-12-10 09:30:00' },
      new Date('2026-12-01T00:00:00+07:00'),
    );

    expect(start).toEqual({
      start: new Date('2026-12-10T09:30:00+07:00'),
      fromOrderTime: false,
    });
  });

  it('should fall back to the order time when the file has no Cancelled Time', () => {
    const orderTime = new Date('2026-12-01T08:00:00+07:00');

    expect(claimStartOf({ 'Cancelled Time': '' }, orderTime)).toEqual({
      start: orderTime,
      fromOrderTime: true,
    });
  });

  it('should fall back to the order time when the Cancelled Time is not a date', () => {
    const orderTime = new Date('2026-12-01T08:00:00+07:00');

    expect(claimStartOf({ 'Cancelled Time': 'soon' }, orderTime)).toEqual({
      start: orderTime,
      fromOrderTime: true,
    });
  });

  it('should fall back to the order time when there is no raw data', () => {
    const orderTime = new Date('2026-12-01T08:00:00+07:00');

    expect(claimStartOf(null, orderTime)).toEqual({
      start: orderTime,
      fromOrderTime: true,
    });
  });
});

describe('deadlineOf and hoursLeft', () => {
  it('should add the Response window hours to the start', () => {
    const start = new Date('2026-12-10T09:00:00+07:00');

    expect(deadlineOf(start, 24)).toEqual(
      new Date('2026-12-11T09:00:00+07:00'),
    );
  });

  it('should count the hours left from now to the deadline', () => {
    const deadline = new Date('2026-12-11T09:00:00+07:00');
    const now = new Date('2026-12-10T21:00:00+07:00');

    expect(hoursLeft(deadline, now)).toBe(12);
  });

  it('should give a negative count once the deadline has passed', () => {
    const deadline = new Date('2026-12-11T09:00:00+07:00');
    const now = new Date('2026-12-11T10:00:00+07:00');

    expect(hoursLeft(deadline, now)).toBe(-1);
  });
});

describe('isDueSoon', () => {
  it('should be true for a claim with under 2 days left and time still left', () => {
    expect(isDueSoon(47.5)).toBe(true);
  });

  it('should be false for a claim with 2 days or more left', () => {
    expect(isDueSoon(48)).toBe(false);
  });

  it('should be false for a claim whose deadline has passed', () => {
    expect(isDueSoon(-0.5)).toBe(false);
  });
});
