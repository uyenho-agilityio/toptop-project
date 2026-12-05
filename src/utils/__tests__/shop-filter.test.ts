import { describe, expect, it } from 'vitest';
import type { FilterShop } from '@/types';
import { resolveShopFilter } from '../shop-filter';

// Platform and shop filters (spec m2-shops-connections, Q-FLT-1, T-23).
const TIKTOK_A = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'A',
  platform: 'tiktok_shop',
} as const;
const TIKTOK_B = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'B',
  platform: 'tiktok_shop',
} as const;
const SHOPEE_C = {
  id: '00000000-0000-4000-8000-000000000003',
  name: 'C',
  platform: 'shopee',
} as const;
const FOREIGN = '00000000-0000-4000-9000-000000000009';

const mixed: FilterShop[] = [TIKTOK_A, TIKTOK_B, SHOPEE_C];
const oneShop: FilterShop[] = [TIKTOK_A];
const shopeeOnly: FilterShop[] = [SHOPEE_C];

describe('resolveShopFilter: what the selects show', () => {
  it('should show the platform select when active shops are on two platforms', () => {
    expect(resolveShopFilter({}, mixed).isPlatformShown).toBe(true);
  });

  it('should hide the platform select when every active shop is on one platform', () => {
    expect(resolveShopFilter({}, [TIKTOK_A, TIKTOK_B]).isPlatformShown).toBe(
      false,
    );
    expect(resolveShopFilter({}, shopeeOnly).isPlatformShown).toBe(false);
  });

  it('should show the shop select when more than one shop can be chosen', () => {
    expect(resolveShopFilter({}, mixed).isShopShown).toBe(true);
  });

  it('should show the shop select disabled when there is only one shop to choose', () => {
    const result = resolveShopFilter({}, oneShop);

    expect(result.isShopShown).toBe(true);
    expect(result.isShopDisabled).toBe(true);
  });

  it('should hide the shop select when the Business has no active shop', () => {
    expect(resolveShopFilter({}, []).isShopShown).toBe(false);
  });
  it('should keep the shop select, disabled, when the chosen platform has one shop (no layout jump)', () => {
    const result = resolveShopFilter({ platform: 'shopee' }, mixed);

    expect(result.isShopShown).toBe(true);
    expect(result.isShopDisabled).toBe(true);
  });

  it('should enable the shop select when the chosen platform has more than one shop', () => {
    expect(
      resolveShopFilter({ platform: 'tiktok_shop' }, mixed).isShopDisabled,
    ).toBe(false);
  });

  it('should list the platforms that have an active shop, in platform order', () => {
    expect(resolveShopFilter({}, [SHOPEE_C, TIKTOK_A]).platformOptions).toEqual(
      ['tiktok_shop', 'shopee'],
    );
  });
});

describe('resolveShopFilter: the chosen values', () => {
  it('should read every active shop when nothing is chosen', () => {
    const result = resolveShopFilter({}, mixed);

    expect(result.platform).toBe(null);
    expect(result.shopId).toBe(null);
    expect(result.shopIds).toEqual([TIKTOK_A.id, TIKTOK_B.id, SHOPEE_C.id]);
  });

  it('should list only the shops of the chosen platform', () => {
    const result = resolveShopFilter({ platform: 'tiktok_shop' }, mixed);

    expect(result.platform).toBe('tiktok_shop');
    expect(result.shopOptions).toEqual([TIKTOK_A, TIKTOK_B]);
    expect(result.shopIds).toEqual([TIKTOK_A.id, TIKTOK_B.id]);
  });

  it('should read only the chosen shop', () => {
    const result = resolveShopFilter({ shop: TIKTOK_B.id }, mixed);

    expect(result.shopId).toBe(TIKTOK_B.id);
    expect(result.shopIds).toEqual([TIKTOK_B.id]);
  });

  it('should fall back to All for a platform that has no active shop', () => {
    const result = resolveShopFilter({ platform: 'shopee' }, [
      TIKTOK_A,
      TIKTOK_B,
    ]);

    expect(result.platform).toBe(null);
    expect(result.isPlatformShown).toBe(false);
    expect(result.shopIds).toEqual([TIKTOK_A.id, TIKTOK_B.id]);
  });

  it('should fall back to All for an unknown platform value', () => {
    expect(resolveShopFilter({ platform: 'lazada' }, mixed).platform).toBe(
      null,
    );
  });

  it('should fall back to All for a shop that is not an active shop of the Business', () => {
    expect(resolveShopFilter({ shop: FOREIGN }, mixed).shopId).toBe(null);
    expect(resolveShopFilter({ shop: 'not-an-id' }, mixed).shopId).toBe(null);
  });

  it('should fall back to All for a shop that is on the other platform', () => {
    const result = resolveShopFilter(
      { platform: 'shopee', shop: TIKTOK_A.id },
      mixed,
    );

    expect(result.shopId).toBe(null);
    expect(result.shopIds).toEqual([SHOPEE_C.id]);
  });

  it('should read no shop when the Business has no active shop', () => {
    const result = resolveShopFilter({ shop: TIKTOK_A.id }, []);

    expect(result.shopId).toBe(null);
    expect(result.shopIds).toEqual([]);
  });

  it('should accept the null that URLSearchParams gives for a missing value', () => {
    const result = resolveShopFilter({ platform: null, shop: null }, mixed);

    expect(result.platform).toBe(null);
    expect(result.shopId).toBe(null);
  });
});
