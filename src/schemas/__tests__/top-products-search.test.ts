import { describe, expect, it } from 'vitest';
import { topProductsSearchSchema } from '../top-products-search';

// The URL param of the top-products lists (T-51, Gate 1): N is 5, 10 or 20, default 10.
// A bad value falls back to 10, never an error page (as T-50).
describe('topProductsSearchSchema', () => {
  it('should default the list size to 10', () => {
    expect(topProductsSearchSchema.parse({})).toEqual({ top: 10 });
  });

  it('should accept 5, 10 and 20', () => {
    expect(topProductsSearchSchema.parse({ top: '5' })).toEqual({ top: 5 });
    expect(topProductsSearchSchema.parse({ top: '20' })).toEqual({ top: 20 });
  });

  it('should fall back to 10 for a size that is not offered', () => {
    expect(topProductsSearchSchema.parse({ top: '7' })).toEqual({ top: 10 });
    expect(topProductsSearchSchema.parse({ top: 'abc' })).toEqual({ top: 10 });
  });
});
