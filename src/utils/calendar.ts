import type { Locale, RangeDraft } from '@/types';

// Monday first, as the Vietnamese calendar starts the week.
const WEEKDAYS: Record<Locale, string[]> = {
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
};

const pad = (value: number) => String(value).padStart(2, '0');

/** The weekday names of the calendar header, Monday first. */
export const getWeekdayLabels = (locale: Locale) => [...WEEKDAYS[locale]];

/** The `yyyy-mm` part of a `yyyy-mm-dd` day. */
export const getMonthOf = (day: string) => day.slice(0, 7);

/** A `yyyy-mm` month moved by `count` months. */
export const shiftMonth = (month: string, count: number) => {
  const index =
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
};

/**
 * The weeks of a `yyyy-mm` month as rows of seven cells, Monday first. A cell
 * is a `yyyy-mm-dd` day, or null outside the month.
 */
export const getMonthWeeks = (month: string): (string | null)[][] => {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  // Sunday is 0 in JavaScript; Monday first makes it the last column.
  const leading = (firstWeekday + 6) % 7;

  const cells: (string | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= length; day += 1) {
    cells.push(`${month}-${pad(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  return Array.from({ length: cells.length / 7 }, (_, row) =>
    cells.slice(row * 7, row * 7 + 7),
  );
};

/**
 * One click of the calendar. The first click sets the start; the second sets
 * the end, swapped when it is before the start. A click after a complete range
 * starts a new one.
 */
export const pickDay = (draft: RangeDraft, day: string): RangeDraft => {
  if (draft.from === null || draft.to !== null) return { from: day, to: null };
  return day < draft.from
    ? { from: day, to: draft.from }
    : { from: draft.from, to: day };
};
