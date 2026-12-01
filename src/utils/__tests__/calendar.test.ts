import { describe, expect, it } from 'vitest';
import {
  getMonthWeeks,
  getWeekdayLabels,
  getMonthOf,
  pickDay,
  shiftMonth,
} from '../calendar';

describe('getMonthWeeks', () => {
  it('should start the week on Monday and pad with empty cells', () => {
    // Nov 1, 2026 is a Sunday, the last cell of the first week.
    const weeks = getMonthWeeks('2026-11');

    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      '2026-11-01',
    ]);
    expect(weeks[1]).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
    ]);
  });

  it('should end with the last day of the month and pad the rest', () => {
    expect(getMonthWeeks('2026-11').at(-1)).toEqual([
      '2026-11-30',
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('should list 29 days for February in a leap year', () => {
    const days = getMonthWeeks('2028-02').flat().filter(Boolean);

    expect(days).toHaveLength(29);
    expect(days.at(-1)).toBe('2028-02-29');
  });

  it('should list 28 days for February in a common year', () => {
    const days = getMonthWeeks('2027-02').flat().filter(Boolean);

    expect(days).toHaveLength(28);
    expect(days.at(-1)).toBe('2027-02-28');
  });
});

describe('shiftMonth', () => {
  it('should move forward across a year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('should move back across a year', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
});

describe('getMonthOf', () => {
  it('should give the yyyy-mm part of a day', () => {
    expect(getMonthOf('2026-11-23')).toBe('2026-11');
  });
});

describe('getWeekdayLabels', () => {
  it('should start with Monday in English', () => {
    expect(getWeekdayLabels('en')).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
  });

  it('should use T2 to T7 and CN in Vietnamese', () => {
    expect(getWeekdayLabels('vi')).toEqual([
      'T2',
      'T3',
      'T4',
      'T5',
      'T6',
      'T7',
      'CN',
    ]);
  });
});

describe('pickDay', () => {
  it('should set the start date on the first pick', () => {
    expect(pickDay({ from: null, to: null }, '2026-11-05')).toEqual({
      from: '2026-11-05',
      to: null,
    });
  });

  it('should set the end date on the second pick', () => {
    expect(pickDay({ from: '2026-11-05', to: null }, '2026-11-10')).toEqual({
      from: '2026-11-05',
      to: '2026-11-10',
    });
  });

  it('should swap the dates when the second pick is before the first', () => {
    expect(pickDay({ from: '2026-11-05', to: null }, '2026-11-02')).toEqual({
      from: '2026-11-02',
      to: '2026-11-05',
    });
  });

  it('should make a one-day range when the same day is picked twice', () => {
    expect(pickDay({ from: '2026-11-05', to: null }, '2026-11-05')).toEqual({
      from: '2026-11-05',
      to: '2026-11-05',
    });
  });

  it('should start a new range when a range is already complete', () => {
    expect(
      pickDay({ from: '2026-11-05', to: '2026-11-10' }, '2026-11-20'),
    ).toEqual({ from: '2026-11-20', to: null });
  });
});
