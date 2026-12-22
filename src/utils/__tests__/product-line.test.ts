import { describe, expect, it } from 'vitest';
import { draftUnitOf, lineOfText, productLineOf } from '../product-line';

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

  it('should put the ready-to-drink 110ml milk in its own line, not in the powder line', () => {
    expect(
      lineOfText('Thùng 48 Hộp Sữa pha sẵn ColosBaby 110ml - Thùng 48 hộp'),
    ).toBe('ColosBaby Gold sữa nước 110ml');
    expect(lineOfText('ColosBaby Gold 0+ lon 900g')).toBe('ColosBaby Gold');
  });

  it('should give a draft the unit its platform names carry: thùng, lốc, otherwise lon', () => {
    expect(draftUnitOf(['Thùng 48 Hộp Sữa pha sẵn ColosBaby 110ml'])).toBe(
      'thùng',
    );
    expect(draftUnitOf(['Lốc 6 ColosBaby Gold'])).toBe('lốc');
    expect(draftUnitOf(['ColosBaby Gold 0+ lon 900g'])).toBe('lon');
    expect(draftUnitOf([])).toBe('lon');
  });
});
