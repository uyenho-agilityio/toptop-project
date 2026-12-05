import type { ShopPlatformCode } from '@/constants';

// An active shop as the filter needs it: its id, name and platform (no connection data).
export type FilterShop = {
  id: string;
  name: string;
  platform: ShopPlatformCode;
};

// The platform and shop filter resolved against the Business's active shops.
// `null` means All. `shopIds` is what the numbers read.
export type ShopFilter = {
  platform: ShopPlatformCode | null;
  shopId: string | null;
  /** Platforms that have an active shop, in platform order. */
  platformOptions: ShopPlatformCode[];
  /** The shops the shop select lists: the chosen platform's, or all. */
  shopOptions: FilterShop[];
  isPlatformShown: boolean;
  isShopShown: boolean;
  /** The shop select is visible but has no real choice. */
  isShopDisabled: boolean;
  shopIds: string[];
};
