import { describe, expect, it } from 'vitest';
import { parseDayText, parseVietnamTimeText } from '../entry-date';

// Dates as the Admin types them or a file holds them (spec Q-IMP-7): d/m/yyyy or
// yyyy-mm-dd, read as calendar days. Order times are read in Vietnam time (+07:00).
describe('parseDayText', () => {
  it('should read d/m/yyyy and yyyy-mm-dd as the same day', () => {
    expect(parseDayText('2/12/2026')).toBe('2026-12-02');
    expect(parseDayText('02/12/2026')).toBe('2026-12-02');
    expect(parseDayText('2026-12-02')).toBe('2026-12-02');
  });

  it('should read day first, so 03/04/2026 is 3 April', () => {
    expect(parseDayText('03/04/2026')).toBe('2026-04-03');
  });

  it('should trim surrounding spaces', () => {
    expect(parseDayText(' 2026-12-02 ')).toBe('2026-12-02');
  });

  it('should refuse days that do not exist and short years', () => {
    expect(parseDayText('31/02/2026')).toBeNull();
    expect(parseDayText('2026-02-30')).toBeNull();
    expect(parseDayText('12/12/26')).toBeNull();
    expect(parseDayText('2026-2-3')).toBeNull();
    expect(parseDayText('')).toBeNull();
  });
});

describe('parseVietnamTimeText', () => {
  it('should read yyyy-mm-dd with a time as Vietnam time', () => {
    expect(parseVietnamTimeText('2026-12-02 10:30')).toBe(
      '2026-12-02T10:30:00+07:00',
    );
    expect(parseVietnamTimeText('2026-12-02T10:30:15')).toBe(
      '2026-12-02T10:30:15+07:00',
    );
  });

  it('should read d/m/yyyy with a time', () => {
    expect(parseVietnamTimeText('2/12/2026 9:05')).toBe(
      '2026-12-02T09:05:00+07:00',
    );
  });

  it('should read a date with no time as midnight', () => {
    expect(parseVietnamTimeText('2026-12-02')).toBe(
      '2026-12-02T00:00:00+07:00',
    );
  });

  it('should refuse an impossible time or day', () => {
    expect(parseVietnamTimeText('2026-12-02 25:00')).toBeNull();
    expect(parseVietnamTimeText('2026-13-01 10:00')).toBeNull();
    expect(parseVietnamTimeText('2026-12-02 10:60')).toBeNull();
    expect(parseVietnamTimeText('not a time')).toBeNull();
  });
});
