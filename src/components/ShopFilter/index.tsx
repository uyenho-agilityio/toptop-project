'use client';

import { useTranslations } from 'next-intl';
import { useCallback, type ChangeEvent } from 'react';
import { Select, type SelectOption } from '@/components/commons';
import { ALL_FILTER_VALUE, SHOP_PLATFORM_LABELS } from '@/constants';
import { useShopFilter } from '@/hooks';
import type { FilterShop } from '@/types';
import { cn, platformFromValue } from '@/utils';

type ShopFilterProps = {
  /** The Business's active shops, read on the server. */
  shops: readonly FilterShop[];
  className?: string;
};

// The platform and shop selects next to the period filter (spec m2-shops-connections,
// Q-FLT-1, T-23). Each select hides when it has no real choice.
export const ShopFilter = ({ shops, className }: ShopFilterProps) => {
  const t = useTranslations('ShopFilter');
  const { filter, setPlatform, setShop } = useShopFilter(shops);

  const platformOptions: SelectOption[] = [
    { value: ALL_FILTER_VALUE, label: t('allPlatforms') },
    ...filter.platformOptions.map(platform => ({
      value: platform,
      label: SHOP_PLATFORM_LABELS[platform],
    })),
  ];
  const shopOptions: SelectOption[] = [
    { value: ALL_FILTER_VALUE, label: t('allShops') },
    ...filter.shopOptions.map(shop => ({ value: shop.id, label: shop.name })),
  ];

  const handlePlatformChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setPlatform(platformFromValue(event.target.value)),
    [setPlatform],
  );
  const handleShopChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setShop(
        event.target.value === ALL_FILTER_VALUE ? null : event.target.value,
      ),
    [setShop],
  );

  return (
    <div
      className={cn('flex min-w-0 flex-wrap items-center gap-sm', className)}
    >
      {filter.isPlatformShown && (
        <Select
          aria-label={t('platform')}
          value={filter.platform ?? ALL_FILTER_VALUE}
          onChange={handlePlatformChange}
          options={platformOptions}
          className="w-40"
        />
      )}
      {filter.isShopShown && (
        <Select
          aria-label={t('shop')}
          value={filter.shopId ?? ALL_FILTER_VALUE}
          onChange={handleShopChange}
          options={shopOptions}
          disabled={filter.isShopDisabled}
          className="w-56"
        />
      )}
    </div>
  );
};
