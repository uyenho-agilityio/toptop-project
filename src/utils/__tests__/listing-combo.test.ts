import { describe, expect, it } from 'vitest';
import { isComboLines } from '@/utils';

// A platform product is a combo when its lines hold more than one item, or one item in a
// quantity above 1 (T-155, spec m3-catalog, P-CAT-3). Such a row is confirmed one by one.
describe('isComboLines', () => {
  it('should not treat one item in quantity 1 as a combo', () => {
    expect(isComboLines([{ quantity: 1 }])).toBe(false);
  });

  it('should treat one item in a quantity above 1 as a combo', () => {
    expect(isComboLines([{ quantity: 2 }])).toBe(true);
  });

  it('should treat several item lines as a combo', () => {
    expect(isComboLines([{ quantity: 1 }, { quantity: 1 }])).toBe(true);
  });

  it('should not treat no lines as a combo', () => {
    expect(isComboLines([])).toBe(false);
  });
});
