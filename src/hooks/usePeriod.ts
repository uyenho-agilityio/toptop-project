'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { CUSTOM_PERIOD, FROM_PARAM, PERIOD_PARAM, TO_PARAM } from '@/constants';
import { usePathname, useRouter } from '@/i18n';
import type { Period } from '@/types';
import {
  getCustomPeriodRange,
  getPeriodRange,
  parsePeriodMode,
  vietnamToday,
} from '@/utils';

/**
 * The shared period of the filter, kept in the URL (Q-PER-4), with its range
 * and the range it is compared with. The custom range (T-22) keeps its two
 * dates in the URL too. Needs a Suspense boundary above it on a prerendered
 * page, because it reads the search params.
 */
export const usePeriod = () => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const today = vietnamToday(new Date());
  const period = parsePeriodMode(searchParams.get(PERIOD_PARAM));
  const range =
    period === CUSTOM_PERIOD
      ? getCustomPeriodRange(
          searchParams.get(FROM_PARAM),
          searchParams.get(TO_PARAM),
          today,
        )
      : getPeriodRange(period, today);

  // A copy keeps every value of a repeated param, such as `shop=a&shop=b`.
  const replaceQuery = useCallback(
    (edit: (query: URLSearchParams) => void) => {
      const query = new URLSearchParams(searchParams);
      edit(query);
      router.replace(`${pathname}?${query}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // A quick period leaves Custom, so the custom dates are removed.
  const setPeriod = useCallback(
    (next: Period) =>
      replaceQuery(query => {
        query.set(PERIOD_PARAM, next);
        query.delete(FROM_PARAM);
        query.delete(TO_PARAM);
      }),
    [replaceQuery],
  );

  const setCustomRange = useCallback(
    (from: string, to: string) =>
      replaceQuery(query => {
        query.set(PERIOD_PARAM, CUSTOM_PERIOD);
        query.set(FROM_PARAM, from);
        query.set(TO_PARAM, to);
      }),
    [replaceQuery],
  );

  return { period, range, setPeriod, setCustomRange };
};
