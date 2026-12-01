import { DEFAULT_PERIOD, PERIODS } from '@/constants';
import type { DateRange, Locale, Period, PeriodRange } from '@/types';
import { formatDate, vietnamDay } from './format';

const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, '0');

/** A `yyyy-mm-dd` day moved by `count` days. */
export const addDays = (day: string, count: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** Today as a `yyyy-mm-dd` day in Vietnam time (spec Q-FND-5). */
export const vietnamToday = (now: Date) => {
  const { year, month, day } = vietnamDay(now);
  return `${year}-${pad(month)}-${pad(day)}`;
};

/** The period in the URL, or Weekly when it is missing or invalid (Q-PER-3). */
export const parsePeriod = (value: string | null | undefined): Period =>
  (PERIODS as readonly string[]).includes(value ?? '')
    ? (value as Period)
    : DEFAULT_PERIOD;

const startOf = (period: Period, today: string) => {
  switch (period) {
    case 'daily':
      return today;
    case 'weekly':
      return addDays(today, -6);
    case 'monthly':
      return `${today.slice(0, 8)}01`;
  }
};

/**
 * The range right before the current one: the whole month before for Monthly
 * (Q-PER-7), else the same number of days (Q-PER-1).
 */
const previousOf = (period: Period, from: string, days: number): DateRange => {
  const to = addDays(from, -1);
  switch (period) {
    case 'monthly':
      return { from: `${to.slice(0, 8)}01`, to };
    case 'daily':
    case 'weekly':
      return { from: addDays(to, -(days - 1)), to };
  }
};

/** The selected range ending today, and the range it is compared with. */
export const getPeriodRange = (period: Period, today: string): PeriodRange => {
  const from = startOf(period, today);
  const days = Math.round((Date.parse(today) - Date.parse(from)) / DAY_MS) + 1;

  return {
    current: { from, to: today },
    previous: previousOf(period, from, days),
    days,
  };
};

/** One date for a one-day range, else `from – to` (Prototype `rangeLabel()`). */
export const formatRangeLabel = ({ from, to }: DateRange, locale: Locale) =>
  from === to
    ? formatDate(from, locale)
    : `${formatDate(from, locale)} – ${formatDate(to, locale)}`;
