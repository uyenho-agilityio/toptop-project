import { describe, expect, it } from 'vitest';
import {
  formatRangeLabel,
  getCustomPeriodRange,
  getFilterQuery,
  getPeriodRange,
  parsePeriod,
  parsePeriodMode,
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

describe('parsePeriodMode', () => {
  it('should read custom and each quick period', () => {
    expect(parsePeriodMode('custom')).toBe('custom');
    expect(parsePeriodMode('daily')).toBe('daily');
  });

  it('should fall back to Weekly for a missing or invalid value', () => {
    expect(parsePeriodMode(null)).toBe('weekly');
    expect(parsePeriodMode('Custom')).toBe('weekly');
  });
});

describe('getCustomPeriodRange', () => {
  const today = '2026-11-23';

  it('should compare a custom range with the same number of days before it', () => {
    expect(getCustomPeriodRange('2026-11-05', '2026-11-10', today)).toEqual({
      current: { from: '2026-11-05', to: '2026-11-10' },
      previous: { from: '2026-10-30', to: '2026-11-04' },
      days: 6,
    });
  });

  it('should swap the dates when the start is after the end', () => {
    expect(
      getCustomPeriodRange('2026-11-10', '2026-11-05', today).current,
    ).toEqual({ from: '2026-11-05', to: '2026-11-10' });
  });

  it('should make a one-day range when both dates are the same day', () => {
    expect(getCustomPeriodRange('2026-11-05', '2026-11-05', today)).toEqual({
      current: { from: '2026-11-05', to: '2026-11-05' },
      previous: { from: '2026-11-04', to: '2026-11-04' },
      days: 1,
    });
  });

  it('should cross a year boundary when comparing', () => {
    expect(
      getCustomPeriodRange('2027-01-03', '2027-01-05', '2027-01-20').previous,
    ).toEqual({ from: '2026-12-31', to: '2027-01-02' });
  });

  it('should count Feb 29 in a leap year when comparing', () => {
    expect(
      getCustomPeriodRange('2028-03-01', '2028-03-01', '2028-03-10').previous,
    ).toEqual({ from: '2028-02-29', to: '2028-02-29' });
  });

  it('should compare a 30-day range that spans February in a leap year', () => {
    expect(
      getCustomPeriodRange('2028-02-01', '2028-03-01', '2028-03-10'),
    ).toEqual({
      current: { from: '2028-02-01', to: '2028-03-01' },
      previous: { from: '2028-01-02', to: '2028-01-31' },
      days: 30,
    });
  });

  it('should fall back to today minus 13 days to today when a date is missing', () => {
    expect(getCustomPeriodRange(null, '2026-11-10', today).current).toEqual({
      from: '2026-11-10',
      to: '2026-11-23',
    });
    expect(getCustomPeriodRange('2026-11-10', undefined, today).days).toBe(14);
  });

  it('should fall back to the default range for an invalid or future date', () => {
    const fallback = { from: '2026-11-10', to: '2026-11-23' };

    expect(
      getCustomPeriodRange('2026-02-30', '2026-11-10', today).current,
    ).toEqual(fallback);
    expect(
      getCustomPeriodRange('2026-11-10', '2026-11-24', today).current,
    ).toEqual(fallback);
    expect(getCustomPeriodRange('nov', 'oops', today).current).toEqual(
      fallback,
    );
  });
});

describe('getFilterQuery', () => {
  it('should keep only the period, custom date, platform and shop params', () => {
    const params = new URLSearchParams(
      'period=custom&from=2026-11-01&to=2026-11-23&platform=shopee&shop=a&tab=x',
    );

    expect(getFilterQuery(params)).toBe(
      '?period=custom&from=2026-11-01&to=2026-11-23&platform=shopee&shop=a',
    );
  });

  it('should keep a quick period without custom dates', () => {
    expect(getFilterQuery(new URLSearchParams('period=monthly'))).toBe(
      '?period=monthly',
    );
  });

  it('should keep the shop and platform on their own (T-23, kept across modules)', () => {
    expect(getFilterQuery(new URLSearchParams('shop=abc'))).toBe('?shop=abc');
    expect(getFilterQuery(new URLSearchParams('platform=tiktok_shop'))).toBe(
      '?platform=tiktok_shop',
    );
  });

  it('should return an empty string when no filter param is set', () => {
    expect(getFilterQuery(new URLSearchParams('tab=x'))).toBe('');
    expect(getFilterQuery(new URLSearchParams(''))).toBe('');
  });
});
