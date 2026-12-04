import {
  CUSTOM_PERIOD,
  DEFAULT_PERIOD,
  FROM_PARAM,
  PERIOD_PARAM,
  PERIODS,
  PLATFORM_PARAM,
  SHOP_PARAM,
  TO_PARAM,
} from '@/constants';
import type {
  DateRange,
  Locale,
  Period,
  PeriodMode,
  PeriodRange,
} from '@/types';
import { formatDate, vietnamDay } from './format';

const DAY_MS = 86_400_000;

// The custom range shown when its dates are missing: today minus 13 days to
// today, as in the Prototype `curRange()` (spec m1-period-filter, edge cases).
const CUSTOM_FALLBACK_DAYS = 13;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

/** The mode in the URL: custom, or a quick period (Weekly when invalid). */
export const parsePeriodMode = (
  value: string | null | undefined,
): PeriodMode => (value === CUSTOM_PERIOD ? CUSTOM_PERIOD : parsePeriod(value));

/**
 * The filter params of a URL, as a query string for links, so the shared
 * period, platform and shop move with the person between modules (T-24).
 * Other params stay out.
 */
export const getFilterQuery = (searchParams: URLSearchParams) => {
  const query = new URLSearchParams();
  for (const key of [
    PERIOD_PARAM,
    FROM_PARAM,
    TO_PARAM,
    PLATFORM_PARAM,
    SHOP_PARAM,
  ]) {
    const value = searchParams.get(key);
    if (value !== null) query.set(key, value);
  }
  return query.size > 0 ? `?${query}` : '';
};

/** A `yyyy-mm-dd` day that is a real calendar day and not after today. */
const parseDay = (value: string | null | undefined, today: string) => {
  if (!value || !DAY_PATTERN.test(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  const isRealDay =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  return isRealDay && value <= today ? value : undefined;
};

/**
 * The custom range from the URL dates (T-22). The dates are swapped when the
 * start is after the end; a missing or invalid date gives the default range.
 * The range before it has the same number of days (Q-PER-1).
 */
export const getCustomPeriodRange = (
  fromValue: string | null | undefined,
  toValue: string | null | undefined,
  today: string,
): PeriodRange => {
  const from = parseDay(fromValue, today);
  const to = parseDay(toValue, today);
  const [start, end] =
    from && to
      ? [from, to].sort()
      : [addDays(today, -CUSTOM_FALLBACK_DAYS), today];
  const days = Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;

  return {
    current: { from: start, to: end },
    previous: getSameDaysBefore(start, days),
    days,
  };
};

const getStartOf = (period: Period, today: string) => {
  switch (period) {
    case 'daily':
      return today;
    case 'weekly':
      return addDays(today, -6);
    case 'monthly':
      return `${today.slice(0, 8)}01`;
  }
};

/** The same number of days directly before `from` (Q-PER-1). */
const getSameDaysBefore = (from: string, days: number): DateRange => {
  const to = addDays(from, -1);
  return { from: addDays(to, -(days - 1)), to };
};

/**
 * The range right before the current one: the whole month before for Monthly
 * (Q-PER-7), else the same number of days (Q-PER-1).
 */
const getPreviousRange = (
  period: Period,
  from: string,
  days: number,
): DateRange => {
  const to = addDays(from, -1);
  switch (period) {
    case 'monthly':
      return { from: `${to.slice(0, 8)}01`, to };
    case 'daily':
    case 'weekly':
      return getSameDaysBefore(from, days);
  }
};

/** The selected range ending today, and the range it is compared with. */
export const getPeriodRange = (period: Period, today: string): PeriodRange => {
  const from = getStartOf(period, today);
  const days = Math.round((Date.parse(today) - Date.parse(from)) / DAY_MS) + 1;

  return {
    current: { from, to: today },
    previous: getPreviousRange(period, from, days),
    days,
  };
};

/** One date for a one-day range, else `from – to` (Prototype `rangeLabel()`). */
export const formatRangeLabel = ({ from, to }: DateRange, locale: Locale) =>
  from === to
    ? formatDate(from, locale)
    : `${formatDate(from, locale)} – ${formatDate(to, locale)}`;
