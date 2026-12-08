import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatMonth,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
} from '../format';

describe('formatMoney', () => {
  it('should write VND with thousands separators for each language', () => {
    expect(formatMoney(1234567, 'vi')).toBe('1.234.567 ₫');
    expect(formatMoney(1234567, 'en')).toBe('1,234,567 ₫');
  });

  it('should have no decimals and round to whole VND', () => {
    expect(formatMoney(999.5, 'en')).toBe('1,000 ₫');
    expect(formatMoney(999.4, 'vi')).toBe('999 ₫');
  });

  it('should show 0 and negative amounts', () => {
    expect(formatMoney(0, 'vi')).toBe('0 ₫');
    expect(formatMoney(-1500000, 'en')).toBe('−1,500,000 ₫');
  });

  it('should keep every digit of a very large amount', () => {
    expect(formatMoney(BigInt('9007199254740993'), 'en')).toBe(
      '9,007,199,254,740,993 ₫',
    );
    expect(formatMoney(1e21, 'vi')).toBe('1.000.000.000.000.000.000.000 ₫');
  });

  it('should reject a value that is not a finite number', () => {
    expect(() => formatMoney(Number.NaN, 'en')).toThrow(RangeError);
    expect(() => formatMoney(Number.POSITIVE_INFINITY, 'en')).toThrow(
      RangeError,
    );
  });
});

describe('formatMoneyCompact', () => {
  it('should use triệu and tỷ in Vietnamese', () => {
    expect(formatMoneyCompact(12_345_678, 'vi')).toBe('12,3 triệu');
    expect(formatMoneyCompact(1_250_000_000, 'vi')).toBe('1,25 tỷ');
  });

  it('should use M ₫ and B ₫ in English', () => {
    expect(formatMoneyCompact(12_345_678, 'en')).toBe('12.3M ₫');
    expect(formatMoneyCompact(1_250_000_000, 'en')).toBe('1.25B ₫');
  });

  it('should write amounts under a million in full', () => {
    expect(formatMoneyCompact(999_999, 'vi')).toBe('999.999 ₫');
    expect(formatMoneyCompact(0, 'en')).toBe('0 ₫');
  });

  it('should keep the sign of a negative amount', () => {
    expect(formatMoneyCompact(-2_500_000, 'en')).toBe('−2.5M ₫');
  });

  it('should handle a very large amount', () => {
    expect(formatMoneyCompact(BigInt('9007199254740993'), 'en')).toBe(
      '9007199.25B ₫',
    );
  });
});

describe('formatNumber', () => {
  it('should group thousands for each language', () => {
    expect(formatNumber(1234567, 'vi')).toBe('1.234.567');
    expect(formatNumber(1234567, 'en')).toBe('1,234,567');
  });

  it('should use a decimal comma in Vietnamese and a decimal point in English', () => {
    expect(formatNumber(1234.5, 'vi', 2)).toBe('1.234,50');
    expect(formatNumber(1234.5, 'en', 2)).toBe('1,234.50');
  });

  it('should show 0 and negative numbers', () => {
    expect(formatNumber(0, 'en')).toBe('0');
    expect(formatNumber(-42, 'vi')).toBe('−42');
  });

  it('should keep every digit of a very large number', () => {
    expect(formatNumber(BigInt('9007199254740993'), 'vi')).toBe(
      '9.007.199.254.740.993',
    );
  });
});

describe('formatDate', () => {
  it('should write d/m/yyyy in Vietnamese and Mon d, yyyy in English', () => {
    expect(formatDate('2026-01-05', 'vi')).toBe('5/1/2026');
    expect(formatDate('2026-01-05', 'en')).toBe('Jan 5, 2026');
  });

  it('should read a moment in Vietnam time', () => {
    // 18:30 UTC on Nov 26 is 01:30 on Nov 27 in Vietnam (UTC+7).
    const moment = new Date('2026-11-26T18:30:00Z');
    expect(formatDate(moment, 'vi')).toBe('27/11/2026');
    expect(formatDate(moment, 'en')).toBe('Nov 27, 2026');
  });

  it('should read an ISO timestamp string in Vietnam time', () => {
    expect(formatDate('2026-12-31T17:00:00Z', 'en')).toBe('Jan 1, 2027');
  });

  it('should reject an invalid date', () => {
    expect(() => formatDate('not a date', 'en')).toThrow(RangeError);
    expect(() => formatDate('2026-02-30', 'en')).toThrow(RangeError);
    expect(() => formatDate(new Date(Number.NaN), 'vi')).toThrow(RangeError);
  });
});

describe('formatMonth', () => {
  it('should write m/yyyy in Vietnamese and Mon yyyy in English', () => {
    expect(formatMonth('2026-12-01', 'vi')).toBe('12/2026');
    expect(formatMonth('2026-11-23', 'en')).toBe('Nov 2026');
    expect(formatMonth('2027-01-31', 'vi')).toBe('1/2027');
  });

  it('should refuse a day that does not exist', () => {
    expect(() => formatMonth('2026-02-30', 'en')).toThrow(RangeError);
  });
});

describe('formatDateTime', () => {
  it('should write the date and the Vietnam time of a moment', () => {
    // 18:30 UTC on Nov 26 is 01:30 on Nov 27 in Vietnam (UTC+7).
    const moment = '2026-11-26T18:30:00Z';
    expect(formatDateTime(moment, 'vi')).toBe('27/11/2026 01:30');
    expect(formatDateTime(moment, 'en')).toBe('Nov 27, 2026 01:30');
  });
});
