import { describe, expect, it } from 'vitest';
import {
  escapeLikePattern,
  generateSkuCode,
  itemVariantText,
  itemStatusVariant,
} from '../inventory';

describe('generateSkuCode', () => {
  it('should start with the SKU prefix and be 8 characters after it', () => {
    const code = generateSkuCode(() => 0.5);

    expect(code.startsWith('SKU-')).toBe(true);
    expect(code.slice(4)).toHaveLength(8);
  });

  it('should use only letters and digits that are easy to read (no 0, O, 1 or I)', () => {
    for (let step = 0; step < 50; step++) {
      const code = generateSkuCode(() => (step * 0.0191) % 1);

      expect(code.slice(4)).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });

  it('should give a different code for a different random source', () => {
    expect(generateSkuCode(() => 0.1)).not.toBe(generateSkuCode(() => 0.9));
  });
});

describe('escapeLikePattern', () => {
  it('should escape the LIKE wildcards and the escape character', () => {
    expect(escapeLikePattern('50%_off\\')).toBe('50\\%\\_off\\\\');
  });

  it('should leave ordinary text alone, Vietnamese included', () => {
    expect(escapeLikePattern('Áo sơ mi')).toBe('Áo sơ mi');
  });
});

describe('itemVariantText', () => {
  it('should join the variant values with a slash', () => {
    expect(itemVariantText(['M', 'Đỏ'])).toBe('M / Đỏ');
  });

  it('should return null when the item has no variant', () => {
    expect(itemVariantText([])).toBeNull();
  });
});

describe('itemStatusVariant', () => {
  it('should show a pending item as a warning, an active one as success and an inactive one as secondary', () => {
    expect(itemStatusVariant('draft')).toBe('warning');
    expect(itemStatusVariant('active')).toBe('success');
    expect(itemStatusVariant('inactive')).toBe('secondary');
  });
});
