// The period a file covers (T-148, spec m2-import-entry.md Q-IMP-12). Each row's day is a
// yyyy-mm-dd text in Vietnam time, so the first and last day are the smallest and largest
// texts: the order of the rows in the file does not matter.

import type { ImportPeriod } from '@/types';
import { vietnamDay } from './format';

/** The Vietnam calendar day of a moment, as yyyy-mm-dd (the day a row counts toward). */
export const dayTextOf = (moment: Date): string => {
  const { year, month, day } = vietnamDay(moment);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

/** The first and last day of the rows that have one, or null when no row has a day. */
export const periodOf = (days: (string | null)[]): ImportPeriod | null => {
  const known = days.filter((day): day is string => day !== null);
  if (known.length === 0) return null;
  const sorted = [...known].sort();
  return { start: sorted[0], end: sorted[sorted.length - 1] };
};

// A yyyy-mm-dd day as dd/mm/yyyy, the way the period is shown (T-148).
const shownDay = (day: string): string => {
  const [year, month, dayOfMonth] = day.split('-');
  return `${dayOfMonth}/${month}/${year}`;
};

/** The period as shown: `dd/mm/yyyy – dd/mm/yyyy`, one date when both days are the same. */
export const formatPeriod = (period: ImportPeriod | null): string | null => {
  if (!period) return null;
  if (period.start === period.end) return shownDay(period.start);
  return `${shownDay(period.start)} – ${shownDay(period.end)}`;
};
