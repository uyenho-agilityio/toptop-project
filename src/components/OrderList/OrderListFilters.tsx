'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useId, useState, type FormEvent } from 'react';
import { Input, Select } from '@/components/commons';
import {
  ALL_FILTER_VALUE,
  ORDER_OUTCOMES,
  ORDER_STATUSES,
  SHOP_PLATFORM_LABELS,
  SHOP_PLATFORMS,
} from '@/constants';
import { usePathname, useRouter } from '@/i18n';
import type { OrderListSearch } from '@/schemas';
import type { FilterShop } from '@/types';
import { orderListHref } from './urlParams';

type OrderListFiltersProps = {
  query: OrderListSearch;
  shops: FilterShop[];
};

// The filter bar: search, platform, shop, status, outcome and the day range. Every
// change goes to the URL, so the server reads the list again with the same filters.
export const OrderListFilters = ({ query, shops }: OrderListFiltersProps) => {
  const t = useTranslations('OrderList');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const searchId = useId();
  const [text, setText] = useState(query.q);

  const go = useCallback(
    (changes: Record<string, string | undefined>) =>
      router.push(orderListHref(pathname, params, changes)),
    [params, pathname, router],
  );

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    go({ q: text.trim() });
  };

  const platformOptions = [
    { value: ALL_FILTER_VALUE, label: t('all') },
    ...SHOP_PLATFORMS.map(platform => ({
      value: platform,
      label: SHOP_PLATFORM_LABELS[platform],
    })),
  ];
  const shopOptions = [
    { value: ALL_FILTER_VALUE, label: t('all') },
    ...shops.map(shop => ({ value: shop.id, label: shop.name })),
  ];
  const statusOptions = [
    { value: ALL_FILTER_VALUE, label: t('all') },
    ...ORDER_STATUSES.map(status => ({
      value: status,
      label: t(`statusText.${status}`),
    })),
  ];
  const outcomeOptions = [
    { value: ALL_FILTER_VALUE, label: t('all') },
    ...ORDER_OUTCOMES.map(outcome => ({
      value: outcome,
      label: t(`outcomeText.${outcome}`),
    })),
  ];

  return (
    <div className="flex flex-wrap items-end gap-md">
      <form onSubmit={handleSearch} className="flex min-w-60 flex-1 gap-sm">
        <label htmlFor={searchId} className="sr-only">
          {t('search')}
        </label>
        <Input
          id={searchId}
          type="search"
          aria-label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={text}
          onChange={event => setText(event.target.value)}
        />
      </form>
      <Select
        aria-label={t('platform')}
        value={query.platform ?? ALL_FILTER_VALUE}
        onChange={value => go({ platform: value })}
        options={platformOptions}
        className="w-40"
      />
      <Select
        aria-label={t('shop')}
        value={query.shop ?? ALL_FILTER_VALUE}
        onChange={value => go({ shop: value })}
        options={shopOptions}
        className="w-40"
      />
      <Select
        aria-label={t('status')}
        value={query.status ?? ALL_FILTER_VALUE}
        onChange={value => go({ status: value })}
        options={statusOptions}
        className="w-40"
      />
      <Select
        aria-label={t('outcome')}
        value={query.outcome ?? ALL_FILTER_VALUE}
        onChange={value => go({ outcome: value })}
        options={outcomeOptions}
        className="w-44"
      />
    </div>
  );
};
