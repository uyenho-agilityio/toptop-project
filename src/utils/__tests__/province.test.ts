import { describe, expect, it } from 'vitest';
import { PROVINCE_UNITS } from '@/constants';
import { toProvinceUnit } from '../province';

// A recipient province as the order file writes it, mapped to one of the 34 units in
// force since 2025-07-01 (spec m4-sales.md, "Province table"). A name that is not in the
// table is shown as written.
describe('toProvinceUnit', () => {
  it('should map a former province to its new unit', () => {
    expect(toProvinceUnit('Bà Rịa - Vũng Tàu')).toBe('Hồ Chí Minh');
    expect(toProvinceUnit('Hà Giang')).toBe('Tuyên Quang');
  });

  it('should ignore case, accents, spacing and the Tỉnh, Thành phố and TP. prefixes', () => {
    expect(toProvinceUnit('ha giang')).toBe('Tuyên Quang');
    expect(toProvinceUnit('  Tỉnh Hà   Giang ')).toBe('Tuyên Quang');
    expect(toProvinceUnit('TP. Hải Phòng')).toBe('Hải Phòng');
    expect(toProvinceUnit('Bà Rịa-Vũng Tàu')).toBe('Hồ Chí Minh');
  });

  it('should keep a name that is not in the table as written', () => {
    expect(toProvinceUnit('Quận 7')).toBe('Quận 7');
  });

  it('should have exactly 34 units, each with a distinct name', () => {
    const names = PROVINCE_UNITS.map(entry => entry.unit);
    expect(names).toHaveLength(34);
    expect(new Set(names).size).toBe(34);
  });
});
