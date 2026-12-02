'use client';

import { useSearchParams } from 'next/navigation';
import { getFilterQuery } from '@/utils';

/**
 * The filter params of the current URL, as a query string such as
 * `?period=monthly`, for links to other modules (T-24). Needs a Suspense
 * boundary above it on a prerendered page, because it reads the search params.
 */
export const useFilterQuery = () => getFilterQuery(useSearchParams());
