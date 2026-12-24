import { describe, expect, it } from 'vitest';
import { growthMatrixSearchSchema } from '../growth-matrix-search';

// The URL params of the growth and margin matrix (T-142). A bad value falls back to its default,
// never an error page: page 1, 15 rows per page, and no platform filter.

describe('growthMatrixSearchSchema', () => {
  it('should use page 1 and 15 rows per page when the params are missing', () => {
    expect(growthMatrixSearchSchema.parse({})).toEqual({
      platform: '',
      matrixPage: 1,
      matrixPageSize: 15,
    });
  });

  it('should keep a valid page and an allowed page size', () => {
    expect(
      growthMatrixSearchSchema.parse({ matrixPage: '3', matrixPageSize: '20' }),
    ).toMatchObject({ matrixPage: 3, matrixPageSize: 20 });
  });

  it('should fall back to page 1 for a page that is not a positive whole number', () => {
    expect(growthMatrixSearchSchema.parse({ matrixPage: '0' }).matrixPage).toBe(
      1,
    );
    expect(
      growthMatrixSearchSchema.parse({ matrixPage: '-4' }).matrixPage,
    ).toBe(1);
    expect(
      growthMatrixSearchSchema.parse({ matrixPage: '2.5' }).matrixPage,
    ).toBe(1);
    expect(
      growthMatrixSearchSchema.parse({ matrixPage: 'abc' }).matrixPage,
    ).toBe(1);
    expect(
      growthMatrixSearchSchema.parse({ matrixPage: '1e308' }).matrixPage,
    ).toBe(1);
  });

  it('should fall back to 15 rows for a page size that is not allowed', () => {
    expect(
      growthMatrixSearchSchema.parse({ matrixPageSize: '1000000' })
        .matrixPageSize,
    ).toBe(15);
    expect(
      growthMatrixSearchSchema.parse({ matrixPageSize: '7' }).matrixPageSize,
    ).toBe(15);
  });

  it('should keep the platform as text, and an empty value means no filter', () => {
    expect(
      growthMatrixSearchSchema.parse({ platform: 'tiktok_shop' }).platform,
    ).toBe('tiktok_shop');
    expect(growthMatrixSearchSchema.parse({ platform: 5 }).platform).toBe('');
  });
});
