'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CARD_FILTER_PARAMS,
  CUSTOM_PERIOD,
  FROM_PARAM,
  PAGE_PARAM,
  PERIOD_PARAM,
  TO_PARAM,
} from '@/constants';
import type { Period } from '@/types';
import {
  getCustomPeriodRange,
  getPeriodRange,
  parsePeriodMode,
  vietnamToday,
} from '@/utils';
import { useQueryEdit } from './useQueryEdit';

/**
 * The shared period of the filter, kept in the URL (Q-PER-4), with its range
 * and the range it is compared with. The custom range (T-22) keeps its two
 * dates in the URL too. Needs a Suspense boundary above it on a prerendered
 * page, because it reads the search params.
 */
export const usePeriod = () => {
  const searchParams = useSearchParams();
  const replaceQuery = useQueryEdit();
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

  // A quick period leaves Custom, so the custom dates are removed. A period change also clears
  // the card filters of the order list (status and cancelled by), which stay only when a card
  // is clicked. It also goes back to the first page of a list.
  const setPeriod = useCallback(
    (next: Period) =>
      replaceQuery(query => {
        query.set(PERIOD_PARAM, next);
        query.delete(FROM_PARAM);
        query.delete(TO_PARAM);
        CARD_FILTER_PARAMS.forEach(key => query.delete(key));
        query.delete(PAGE_PARAM);
      }),
    [replaceQuery],
  );

  const setCustomRange = useCallback(
    (from: string, to: string) =>
      replaceQuery(query => {
        query.set(PERIOD_PARAM, CUSTOM_PERIOD);
        query.set(FROM_PARAM, from);
        query.set(TO_PARAM, to);
        CARD_FILTER_PARAMS.forEach(key => query.delete(key));
        query.delete(PAGE_PARAM);
      }),
    [replaceQuery],
  );

  return { period, range, setPeriod, setCustomRange };
};
