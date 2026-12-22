import { describe, expect, it } from 'vitest';
import {
  comboQuantityOf,
  suggestComboOf,
  hasComboWords,
} from '../platform-combo';

// A combo is suggested from a platform file only when the name says "Combo N" and the seller
// SKU ends with "_0N", with the same N (T-156, spec m3-catalog, Q-MAP-6). The base is the
// SKU without that suffix.

describe('suggestComboOf', () => {
  it('should suggest the base code and quantity when the name and SKU suffix agree', () => {
    expect(suggestComboOf('Hộp kem dưỡng Combo 2', 'KEM-01_02')).toEqual({
      baseCode: 'KEM-01',
      quantity: 2,
    });
  });

  it('should match the word combo in any letter case', () => {
    expect(suggestComboOf('COMBO 2 hộp', 'XYZ_02')).toEqual({
      baseCode: 'XYZ',
      quantity: 2,
    });
  });

  it('should suggest nothing when the two numbers differ', () => {
    expect(suggestComboOf('Combo 3', 'ABC_02')).toBeNull();
  });

  it('should suggest nothing when the name has no combo word', () => {
    expect(suggestComboOf('Kem dưỡng ẩm', 'ABC_02')).toBeNull();
  });

  it('should suggest nothing when the SKU has no suffix', () => {
    expect(suggestComboOf('Combo 2', 'ABC')).toBeNull();
  });

  it('should read N of ten or more with its leading zero, as _010', () => {
    expect(suggestComboOf('Combo 10', 'ABC_010')).toEqual({
      baseCode: 'ABC',
      quantity: 10,
    });
    expect(suggestComboOf('Combo 10', 'ABC_10')).toBeNull();
  });

  it('should suggest nothing when the base code would be empty', () => {
    expect(suggestComboOf('Combo 2', '_02')).toBeNull();
  });

  it('should suggest nothing when the seller SKU is empty', () => {
    expect(suggestComboOf('Combo 2', null)).toBeNull();
  });

  it('should suggest nothing when N is zero, since a combo needs at least one unit', () => {
    expect(suggestComboOf('Combo 0', 'ABC_00')).toBeNull();
  });

  it('should suggest any N of one or more, such as 1000, for a shop that packs that many', () => {
    expect(suggestComboOf('Combo 1000', 'ABC_01000')).toEqual({
      baseCode: 'ABC',
      quantity: 1000,
    });
  });

  it('should suggest nothing when N does not fit the quantity column', () => {
    expect(suggestComboOf('Combo 2147483648', 'ABC_02147483648')).toBeNull();
    expect(
      suggestComboOf('Combo 99999999999999', 'ABC_099999999999999'),
    ).toBeNull();
  });
});

describe('suggestComboOf: pack words', () => {
  it('should read "Lốc N" as a combo of N, with the same suffix rule', () => {
    expect(suggestComboOf('Sữa tươi Lốc 6 hộp', 'SUA-01_06')).toEqual({
      baseCode: 'SUA-01',
      quantity: 6,
    });
    expect(suggestComboOf('Sữa tươi LỐC 12 hộp', 'SUA-01_012')).toEqual({
      baseCode: 'SUA-01',
      quantity: 12,
    });
  });

  it('should suggest nothing when the pack count and the SKU suffix differ', () => {
    expect(suggestComboOf('Sữa tươi Lốc 6 hộp', 'SUA-01_02')).toBeNull();
  });
});

describe('suggestComboOf: a carton is one item', () => {
  it('should suggest nothing for a carton of 48 with a _01 suffix, since it is one unit, not a combo', () => {
    expect(
      suggestComboOf('Sữa nước 110ml, thùng 48 hộp', 'SUA-02_01'),
    ).toBeNull();
  });
});

describe('hasComboWords', () => {
  it('should find a pack word in a name or a variation, with or without a number', () => {
    expect(hasComboWords('Oggi Combo 2 Lon Oggi Cam 900g')).toBe(true);
    expect(hasComboWords('GĐ0 combo 2')).toBe(true);
    expect(hasComboWords('Lốc 6 sữa')).toBe(true);
    expect(hasComboWords('Combo ColosBaby Gold')).toBe(true);
    expect(hasComboWords('combo Colosbaby Gold Tổng Hợp')).toBe(true);
    expect(hasComboWords('Thùng 48 hộp')).toBe(false);
    expect(hasComboWords('Oggi Gold 900g')).toBe(false);
  });

  it('should read the pack quantity of a combo name or variation, and return null when it has no number', () => {
    expect(comboQuantityOf('Combo 2 ColosBaby Gold')).toBe(2);
    expect(comboQuantityOf('ColosBaby Gold', 'Lốc 6')).toBe(6);
    expect(comboQuantityOf('Combo ColosBaby Gold')).toBeNull();
  });
});
