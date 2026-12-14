'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button, Card, Input, Select } from '@/components/commons';
import { INVENTORY_PATH } from '@/constants';
import { Link } from '@/i18n';
import type { InventoryCategoryOption, InventoryListFilter } from '@/types';
import { cn } from '@/utils';

type InventoryFiltersProps = {
  categories: readonly InventoryCategoryOption[];
  /** The filter the page was loaded with, so the form keeps it. */
  filter: InventoryListFilter;
  /** False when no item has a category, so the category select is left out. */
  showCategory?: boolean;
};

// The search and the filters of the Inventory list (T-64). It is a plain GET form, so
// the URL carries the filter and the page loads it on the server. A blank select
// value means "all" and is dropped by the page.
export const InventoryFilters = ({
  categories,
  filter,
  showCategory = true,
}: InventoryFiltersProps) => {
  const t = useTranslations('Inventory');
  const searchId = useId();
  const categoryId = useId();
  const statusId = useId();
  const pendingId = useId();
  const noStockId = useId();
  const [category, setCategory] = useState(filter.category ?? '');
  const [status, setStatus] = useState(filter.status ?? '');

  const categoryOptions = [
    { value: '', label: t('allCategories') },
    { value: 'none', label: t('uncategorisedFilter') },
    ...categories.map(option => ({ value: option.id, label: option.name })),
  ];
  const statusOptions = [
    { value: '', label: t('allStatuses') },
    { value: 'active', label: t('status.active') },
    { value: 'inactive', label: t('status.inactive') },
  ];

  return (
    <Card size="sm">
      <form
        method="get"
        role="search"
        aria-label={t('title')}
        className="flex flex-wrap items-end gap-md"
      >
        <div className="flex min-w-0 flex-col gap-xs sm:w-72">
          <Input
            id={searchId}
            aria-label={t('search')}
            name="q"
            type="search"
            defaultValue={filter.q ?? ''}
            placeholder={t('searchPlaceholder')}
          />
        </div>

        {showCategory && (
          <div className="flex flex-col gap-xs">
            <Select
              id={categoryId}
              aria-label={t('categoryFilter')}
              value={category}
              onChange={setCategory}
              options={categoryOptions}
              size="md"
              className="w-48"
            />
            <input type="hidden" name="category" value={category} />
          </div>
        )}

        <div className="flex flex-col gap-xs">
          <Select
            id={statusId}
            aria-label={t('statusFilter')}
            value={status}
            onChange={setStatus}
            options={statusOptions}
            size="md"
            className="w-48"
          />
          <input type="hidden" name="status" value={status} />
        </div>

        <div className="flex flex-1 items-center gap-sm">
          <div className="flex items-center gap-md">
            <label
              htmlFor={pendingId}
              className="flex h-control-md items-center gap-sm text-sm"
            >
              <input
                id={pendingId}
                type="checkbox"
                name="pending"
                value="1"
                defaultChecked={filter.pending}
                className="size-4 accent-primary"
              />
              {t('pendingFilter')}
            </label>

            <label
              htmlFor={noStockId}
              className="flex h-control-md items-center gap-sm text-sm"
            >
              <input
                id={noStockId}
                type="checkbox"
                name="noStock"
                value="1"
                defaultChecked={filter.noStock}
                className="size-4 accent-primary"
              />
              {t('noStockFilter')}
            </label>
          </div>
          <div className="ml-auto flex items-center gap-xs">
            <Button type="submit">{t('apply')}</Button>
            <Link
              href={INVENTORY_PATH}
              className={cn(
                'inline-flex h-control-md items-center rounded-md border border-border px-md text-sm',
              )}
            >
              {t('reset')}
            </Link>
          </div>
        </div>
      </form>
    </Card>
  );
};
