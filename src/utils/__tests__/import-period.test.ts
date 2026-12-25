import { describe, expect, it } from 'vitest';
import { dayTextOf, formatPeriod, periodOf } from '../import-period';

// The period a file covers (T-148, spec m2-import-entry.md Q-IMP-12): the first and last
// day of its rows, as yyyy-mm-dd days in Vietnam time. Rows with no day are skipped.

describe('periodOf', () => {
  it('should return the first and last day of rows in date order', () => {
    expect(periodOf(['2026-12-01', '2026-12-15', '2026-12-31'])).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    });
  });

  it('should return the same first and last day of rows not in date order', () => {
    expect(
      periodOf(['2026-12-20', '2026-12-03', '2026-12-31', '2026-12-09']),
    ).toEqual({ start: '2026-12-03', end: '2026-12-31' });
  });

  it('should return the same day as start and end for one row', () => {
    expect(periodOf(['2026-12-07'])).toEqual({
      start: '2026-12-07',
      end: '2026-12-07',
    });
  });

  it('should skip rows with no day', () => {
    expect(periodOf([null, '2026-11-30', null, '2026-12-02'])).toEqual({
      start: '2026-11-30',
      end: '2026-12-02',
    });
  });

  it('should return null when no row has a day', () => {
    expect(periodOf([])).toBeNull();
    expect(periodOf([null, null])).toBeNull();
  });
});

describe('dayTextOf', () => {
  it('should read a moment as its yyyy-mm-dd day in Vietnam time', () => {
    expect(dayTextOf(new Date('2026-12-31T17:30:00Z'))).toBe('2027-01-01');
  });

  it('should keep the day of a moment just before Vietnam midnight', () => {
    expect(dayTextOf(new Date('2026-12-31T16:29:59Z'))).toBe('2026-12-31');
  });
});

describe('formatPeriod', () => {
  it('should show the first and last day as dd/mm/yyyy with a dash between them', () => {
    expect(formatPeriod({ start: '2026-12-01', end: '2026-12-31' })).toBe(
      '01/12/2026 – 31/12/2026',
    );
  });

  it('should show one day once when the first and last day are the same', () => {
    expect(formatPeriod({ start: '2026-12-07', end: '2026-12-07' })).toBe(
      '07/12/2026',
    );
  });

  it('should return null when there is no period', () => {
    expect(formatPeriod(null)).toBeNull();
  });
});
