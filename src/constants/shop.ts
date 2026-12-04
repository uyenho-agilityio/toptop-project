// Shop name length in characters, after trimming (Q-SHOP-3).
export const SHOP_NAME_MIN_LENGTH = 1;
export const SHOP_NAME_MAX_LENGTH = 80;

// The platforms a shop can belong to; they match the `platform` lookup table.
export const SHOP_PLATFORMS = ['tiktok_shop', 'shopee'] as const;

export type ShopPlatformCode = (typeof SHOP_PLATFORMS)[number];

// Platform names are brand names, so they are not translated (spec m2-shops-connections, UI).
export const SHOP_PLATFORM_LABELS: Record<ShopPlatformCode, string> = {
  tiktok_shop: 'TikTok Shop',
  shopee: 'Shopee',
};

// A shop is active (in filters, imports and numbers) or inactive (kept, but
// left out of them). Shops are never deleted (Q-SHOP-2).
export const SHOP_STATUSES = ['active', 'inactive'] as const;

export type ShopStatus = (typeof SHOP_STATUSES)[number];

// The page that manages the shops, under the locale prefix.
export const SHOPS_PATH = '/settings/shops';

// Where a shop record comes from when an Admin adds it by hand (`record_source`).
export const SHOP_SOURCE_CODE = 'manual_entry';
