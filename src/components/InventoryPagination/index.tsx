'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useId } from 'react';
import { Select } from '@/components/commons';
import { INVENTORY_PAGE_SIZES } from '@/constants';
import { Link, usePathname, useRouter } from '@/i18n';
import type { InventoryPaging } from '@/types';

type InventoryPaginationProps = {
  paging: InventoryPaging;
  /** The URL param of the page; `page` unless a list on the same page has its own. */
  pageParam?: string;
  /** The URL param of the rows per page; `pageSize` unless a list has its own. */
  pageSizeParam?: string;
  /** The rows per page the select offers; the Inventory sizes by default. */
  sizes?: readonly number[];
};

// The footer of the Inventory table (T-74 review): rows per page (5, 10, 15 or 20), the range
// shown and the previous and next page. It is driven by the URL, so the page, the rows per page
// and the filters all stay in the address and the page loads them from the server.
export const InventoryPagination = ({
  paging,
  pageParam = 'page',
  pageSizeParam = 'pageSize',
  sizes = INVENTORY_PAGE_SIZES,
}: InventoryPaginationProps) => {
  const t = useTranslations('InventoryPagination');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pageSizeId = useId();

  const hrefForPage = (page: number) => {
    const next = new URLSearchParams(params.toString());
    next.set(pageParam, String(page));
    return `${pathname}?${next.toString()}`;
  };

  const handlePageSizeChange = useCallback(
    (value: string) => {
      // A new size starts again on the first page, so the range stays inside the list.
      const next = new URLSearchParams(params.toString());
      next.delete(pageParam);
      next.set(pageSizeParam, value);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router, pageParam, pageSizeParam],
  );

  const hasPrevious = paging.page > 1;
  const hasNext = paging.page < paging.pageCount;
  const sizeOptions = sizes.map(size => ({
    value: String(size),
    label: String(size),
  }));

  return (
    <div className="flex flex-wrap items-center justify-between gap-md text-sm">
      <div className="flex items-center gap-sm">
        <label htmlFor={pageSizeId} className="text-muted-foreground">
          {t('rowsPerPage')}
        </label>
        <Select
          id={pageSizeId}
          aria-label={t('rowsPerPage')}
          value={String(paging.pageSize)}
          onChange={handlePageSizeChange}
          options={sizeOptions}
          className="w-20"
        />
      </div>
      <div className="flex items-center gap-md">
        <span className="tabular-nums">
          {t('range', {
            from: paging.from,
            to: paging.to,
            total: paging.total,
          })}
        </span>
        {hasPrevious ? (
          <Link
            href={hrefForPage(paging.page - 1)}
            aria-label={t('previousPage')}
            className="rounded-md p-xs"
          >
            <ChevronLeft className="size-icon-sm" />
          </Link>
        ) : (
          <span aria-disabled className="p-xs text-muted-foreground">
            <ChevronLeft className="size-icon-sm" />
          </span>
        )}
        {hasNext ? (
          <Link
            href={hrefForPage(paging.page + 1)}
            aria-label={t('nextPage')}
            className="rounded-md p-xs"
          >
            <ChevronRight className="size-icon-sm" />
          </Link>
        ) : (
          <span aria-disabled className="p-xs text-muted-foreground">
            <ChevronRight className="size-icon-sm" />
          </span>
        )}
      </div>
    </div>
  );
};
