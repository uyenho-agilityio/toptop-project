'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n';

/**
 * Edits the URL query on the current path and keeps every other param (T-24).
 * A copy keeps every value of a repeated param, such as `shop=a&shop=b`.
 * Needs a Suspense boundary above it on a prerendered page.
 */
export const useQueryEdit = () => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  return useCallback(
    (edit: (query: URLSearchParams) => void) => {
      const query = new URLSearchParams(searchParams);
      edit(query);
      const search = query.toString();
      router.replace(search ? `${pathname}?${search}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );
};
