import { describe, expect, it } from 'vitest';
import { productLineOf } from '../product-line';

// The match of a platform product name to a product line of the shop (the constant of the
// product lines). A name with no keyword of a line matches nothing and stays with the Admin.

describe('productLineOf', () => {
  it('should return the product line whose keyword the name contains, ignoring case', () => {
    expect(productLineOf('OGGI Gold - Sữa Bổ Sung Cho Trẻ 200g')).toBe(
      'Oggi Gold',
    );
    expect(productLineOf('VitaDairy ColosBaby Lactoferrin - Sữa Bột')).toBe(
      'ColosBaby Lactoferrin',
    );
  });

  it('should return null for a name that contains no keyword of any line', () => {
    expect(productLineOf('Sua tuoi 1L')).toBeNull();
  });

  it('should return null for a combo name, which never becomes an item of its own', () => {
    expect(productLineOf('Combo ColosBaby Thanh Nhạt Mẫu Mới')).toBeNull();
    expect(productLineOf('Oggi Combo 2 Lon Oggi Cam 900g')).toBeNull();
  });
});
