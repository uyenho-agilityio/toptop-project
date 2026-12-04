import { SHOP_PLATFORMS, type ShopPlatformCode } from '@/constants';
import { filterParamsSchema } from '@/schemas';
import type { FilterShop, ShopFilter } from '@/types';

// The platform and shop filter, resolved against the active shops (spec
// m2-shops-connections, Q-FLT-1, T-23). Bad or foreign values fall back to All.
// A shop select is shown only when there is more than one shop to choose, and
// the platform select only when the active shops are on more than one platform.

type RawFilterQuery = { platform?: string | null; shop?: string | null };

/** The platform select value to a platform, or null for All. */
export const platformFromValue = (value: string): ShopPlatformCode | null =>
  (SHOP_PLATFORMS as readonly string[]).includes(value)
    ? (value as ShopPlatformCode)
    : null;

/** Resolve the URL params against the Business's active shops. */
export const resolveShopFilter = (
  query: RawFilterQuery,
  shops: readonly FilterShop[],
): ShopFilter => {
  const params = filterParamsSchema.parse({
    platform: query.platform ?? undefined,
    shop: query.shop ?? undefined,
  });

  const platformOptions = SHOP_PLATFORMS.filter(platform =>
    shops.some(shop => shop.platform === platform),
  );
  const isPlatformShown = platformOptions.length > 1;

  // A platform only counts when the select can show it and an active shop is on it.
  const platform =
    isPlatformShown &&
    params.platform !== undefined &&
    platformOptions.includes(params.platform)
      ? params.platform
      : null;

  const shopOptions = shops.filter(
    shop => platform === null || shop.platform === platform,
  );
  // The shop select stays visible once a platform is chosen, so the layout does not
  // jump; it is disabled when there is no real choice. With All platforms it hides
  // when there is one shop to choose.
  const isShopShown = shopOptions.length > 1 || platform !== null;
  const isShopDisabled = shopOptions.length <= 1;

  // A shop counts only when it is one of the choices.
  const shopId =
    params.shop !== undefined &&
    shopOptions.some(item => item.id === params.shop)
      ? params.shop
      : null;

  return {
    platform,
    shopId,
    platformOptions,
    shopOptions,
    isPlatformShown,
    isShopShown,
    isShopDisabled,
    shopIds: shopId === null ? shopOptions.map(shop => shop.id) : [shopId],
  };
};
