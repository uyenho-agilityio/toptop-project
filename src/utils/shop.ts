import type { ShopStatus } from '@/constants';

// The key that decides whether two shop names are the same (Q-SHOP-3): case and
// surrounding spaces do not count. The database index uses the same rule.
export const normalizeShopName = (name: string): string =>
  name.trim().toLowerCase();

const STATUS_RANK: Record<ShopStatus, number> = { active: 0, inactive: 1 };

// The order of the shop list: active shops first, then inactive ones (muted),
// each group by name. Returns a new list.
export const orderShops = <T extends { name: string; status: ShopStatus }>(
  shops: readonly T[],
): T[] =>
  [...shops].sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      a.name.localeCompare(b.name),
  );
