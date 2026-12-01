'use client';

import { useSearchParams } from 'next/navigation';
import { PERIOD_PARAM } from '@/constants';
import { usePathname, useRouter } from '@/i18n';
import type { Period } from '@/types';
import { getPeriodRange, parsePeriod, vietnamToday } from '@/utils';

/**
 * The shared period of the filter, kept in the URL (Q-PER-4), with its range
 * and the range it is compared with. Needs a Suspense boundary above it on a
 * prerendered page, because it reads the search params.
 */
export const usePeriod = () => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const period = parsePeriod(searchParams.get(PERIOD_PARAM));
  const range = getPeriodRange(period, vietnamToday(new Date()));

  const setPeriod = (next: Period) => {
    // A copy keeps every value of a repeated param, such as `shop=a&shop=b`.
    const query = new URLSearchParams(searchParams);
    query.set(PERIOD_PARAM, next);
    router.replace(`${pathname}?${query}`, { scroll: false });
  };

  return { period, range, setPeriod };
};
