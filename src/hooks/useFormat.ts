import { hasLocale, useLocale } from 'next-intl';
import { DEFAULT_LOCALE, LOCALES } from '@/constants';
import type { DateRange } from '@/types';
import {
  formatDate,
  formatDateTime,
  formatMonth,
  formatMoney,
  formatMoneyCompact,
  formatNumber,
  formatRangeLabel,
  getWeekdayLabels,
} from '@/utils';

type Amount = number | bigint;

/** The shared format helpers, bound to the active language. */
export const useFormat = () => {
  const active = useLocale();
  const locale = hasLocale(LOCALES, active) ? active : DEFAULT_LOCALE;

  return {
    formatMoney: (value: Amount) => formatMoney(value, locale),
    formatMoneyCompact: (value: Amount) => formatMoneyCompact(value, locale),
    formatNumber: (value: Amount, fractionDigits?: number) =>
      formatNumber(value, locale, fractionDigits),
    formatDate: (value: Date | string) => formatDate(value, locale),
    formatDateTime: (value: string) => formatDateTime(value, locale),
    formatMonth: (value: string) => formatMonth(value, locale),
    formatRangeLabel: (range: DateRange) => formatRangeLabel(range, locale),
    weekdayLabels: () => getWeekdayLabels(locale),
  };
};
