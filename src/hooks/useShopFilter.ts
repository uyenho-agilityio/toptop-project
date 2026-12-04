'use client';

import { useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { PLATFORM_PARAM, SHOP_PARAM, type ShopPlatformCode } from '@/constants';
import type { FilterShop } from '@/types';
import { resolveShopFilter } from '@/utils';
import { useQueryEdit } from './useQueryEdit';

/**
 * The platform and shop filter, kept in the URL next to the period (Q-FLT-2),
 * resolved against the active shops. Choosing a platform clears the shop when
 * the shop is not on that platform (Prototype `fixFilters()`).
 * Needs a Suspense boundary above it on a prerendered page.
 */
export const useShopFilter = (shops: readonly FilterShop[]) => {
  const searchParams = useSearchParams();
  const replaceQuery = useQueryEdit();

  const filter = resolveShopFilter(
    {
      platform: searchParams.get(PLATFORM_PARAM),
      shop: searchParams.get(SHOP_PARAM),
    },
    shops,
  );

  const setPlatform = useCallback(
    (platform: ShopPlatformCode | null) =>
      replaceQuery(query => {
        if (platform === null) {
          query.delete(PLATFORM_PARAM);
        } else {
          query.set(PLATFORM_PARAM, platform);
        }
        const shopId = query.get(SHOP_PARAM);
        const shopPlatform = shops.find(shop => shop.id === shopId)?.platform;
        if (platform !== null && shopPlatform !== platform) {
          query.delete(SHOP_PARAM);
        }
      }),
    [replaceQuery, shops],
  );

  const setShop = useCallback(
    (shopId: string | null) =>
      replaceQuery(query => {
        if (shopId === null) {
          query.delete(SHOP_PARAM);
        } else {
          query.set(SHOP_PARAM, shopId);
        }
      }),
    [replaceQuery],
  );

  return { filter, setPlatform, setShop };
};
