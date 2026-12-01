import { describe, expect, it } from 'vitest';
import {
  formatRangeLabel,
  getPeriodRange,
  parsePeriod,
  vietnamToday,
} from '../period';

describe('getPeriodRange', () => {
  it('should compare Daily with the day before', () => {
    expect(getPeriodRange('daily', '2026-11-23')).toEqual({
      current: { from: '2026-11-23', to: '2026-11-23' },
      previous: { from: '2026-11-22', to: '2026-11-22' },
      days: 1,
    });
  });

  it('should compare Weekly with the 7 days before', () => {
    expect(getPeriodRange('weekly', '2026-11-23')).toEqual({
      current: { from: '2026-11-17', to: '2026-11-23' },
      previous: { from: '2026-11-10', to: '2026-11-16' },
      days: 7,
    });
  });

  it('should compare Monthly with the whole month before', () => {
    // Spec Q-PER-7: Nov 1 to 23 compares with Oct 1 to 31.
    expect(getPeriodRange('monthly', '2026-11-23')).toEqual({
      current: { from: '2026-11-01', to: '2026-11-23' },
      previous: { from: '2026-10-01', to: '2026-10-31' },
      days: 23,
    });
  });

  it('should make Monthly one day on the 1st and still compare the whole month before', () => {
    expect(getPeriodRange('monthly', '2026-12-01')).toEqual({
      current: { from: '2026-12-01', to: '2026-12-01' },
      previous: { from: '2026-11-01', to: '2026-11-30' },
      days: 1,
    });
  });

  it('should compare Monthly in January with December of the year before', () => {
    expect(getPeriodRange('monthly', '2027-01-15').previous).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('should compare Daily on Jan 1 with Dec 31 of the year before', () => {
    expect(getPeriodRange('daily', '2027-01-01').previous).toEqual({
      from: '2026-12-31',
      to: '2026-12-31',
    });
  });

  it('should count Feb 29 in a leap year', () => {
    expect(getPeriodRange('weekly', '2028-03-03')).toEqual({
      current: { from: '2028-02-26', to: '2028-03-03' },
      previous: { from: '2028-02-19', to: '2028-02-25' },
      days: 7,
    });
    expect(getPeriodRange('monthly', '2028-03-31').previous).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
  });

  it('should skip Feb 29 in a common year', () => {
    expect(getPeriodRange('monthly', '2027-03-31').previous).toEqual({
      from: '2027-02-01',
      to: '2027-02-28',
    });
  });
});

describe('parsePeriod', () => {
  it('should read each quick period', () => {
    expect(parsePeriod('daily')).toBe('daily');
    expect(parsePeriod('weekly')).toBe('weekly');
    expect(parsePeriod('monthly')).toBe('monthly');
  });

  it('should fall back to Weekly for a missing or invalid value', () => {
    expect(parsePeriod(null)).toBe('weekly');
    expect(parsePeriod(undefined)).toBe('weekly');
    expect(parsePeriod('')).toBe('weekly');
    expect(parsePeriod('custom')).toBe('weekly');
    expect(parsePeriod('DAILY')).toBe('weekly');
    expect(parsePeriod('<script>')).toBe('weekly');
  });
});

describe('vietnamToday', () => {
  it('should give the day in Vietnam time', () => {
    expect(vietnamToday(new Date('2026-11-23T16:59:00Z'))).toBe('2026-11-23');
    expect(vietnamToday(new Date('2026-11-23T17:30:00Z'))).toBe('2026-11-24');
  });
});

describe('formatRangeLabel', () => {
  it('should write one date when the range is one day', () => {
    const day = { from: '2026-11-23', to: '2026-11-23' };
    expect(formatRangeLabel(day, 'en')).toBe('Nov 23, 2026');
    expect(formatRangeLabel(day, 'vi')).toBe('23/11/2026');
  });

  it('should write both ends of a longer range', () => {
    const week = { from: '2026-11-17', to: '2026-11-23' };
    expect(formatRangeLabel(week, 'en')).toBe('Nov 17, 2026 – Nov 23, 2026');
    expect(formatRangeLabel(week, 'vi')).toBe('17/11/2026 – 23/11/2026');
  });
});
