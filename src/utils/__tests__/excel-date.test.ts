import { describe, expect, it } from 'vitest';
import { parseExcelDate } from '../excel-date';

// An Excel date cell is a day number (days since 30 December 1899) with the time as
// its fraction. It is read as Vietnam time, like every other order time (Q-IMP-7).
describe('parseExcelDate', () => {
  it('should read a whole day number as midnight in Vietnam time', () => {
    expect(parseExcelDate(45000)).toBe('2023-03-15T00:00:00+07:00');
    expect(parseExcelDate(44927)).toBe('2023-01-01T00:00:00+07:00');
  });

  it('should read the fraction of the day as the time', () => {
    expect(parseExcelDate(45000.5)).toBe('2023-03-15T12:00:00+07:00');
  });

  it('should round the time to the second and carry into the next day', () => {
    expect(parseExcelDate(45000.999999)).toBe('2023-03-16T00:00:00+07:00');
  });

  it('should read the first day after the 1900 leap-year error as 1 March 1900', () => {
    expect(parseExcelDate(61)).toBe('1900-03-01T00:00:00+07:00');
  });

  it('should refuse numbers that are not dates', () => {
    expect(parseExcelDate(0)).toBeNull();
    expect(parseExcelDate(60)).toBeNull();
    expect(parseExcelDate(-1)).toBeNull();
    expect(parseExcelDate(Number.NaN)).toBeNull();
    expect(parseExcelDate(Number.POSITIVE_INFINITY)).toBeNull();
  });
});
