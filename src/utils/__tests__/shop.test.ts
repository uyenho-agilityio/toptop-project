import { describe, expect, it } from 'vitest';
import { normalizeShopName, orderShops } from '../shop';

describe('normalizeShopName', () => {
  it('should treat names that differ only by case or surrounding spaces as the same (Q-SHOP-3)', () => {
    expect(normalizeShopName('  Hoa Mai TikTok ')).toBe(
      normalizeShopName('hoa mai tiktok'),
    );
  });

  it('should keep the spaces inside a name', () => {
    expect(normalizeShopName('Hoa Mai')).not.toBe(normalizeShopName('HoaMai'));
  });
});

describe('orderShops', () => {
  const shops = [
    { name: 'Zeta', status: 'inactive' as const },
    { name: 'Beta', status: 'active' as const },
    { name: 'Alpha', status: 'active' as const },
    { name: 'Gamma', status: 'inactive' as const },
  ];

  it('should list active shops first, then inactive ones, each group by name', () => {
    expect(orderShops(shops).map(shop => shop.name)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
      'Zeta',
    ]);
  });

  it('should not change the list it is given', () => {
    const copy = [...shops];
    orderShops(shops);
    expect(shops).toEqual(copy);
  });
});
