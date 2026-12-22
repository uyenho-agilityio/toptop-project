import { describe, expect, it } from 'vitest';
import { salesByItemSearchSchema } from '../sales-by-item-search';

// The URL params of the Platforms tab (T-50). A missing or empty value means no filter,
// and a bad value never shows an error page: it falls back to no filter.
describe('salesByItemSearchSchema', () => {
  it('should default the platform and item filters to empty', () => {
    expect(salesByItemSearchSchema.parse({})).toEqual({
      platform: '',
      item: '',
    });
  });

  it('should keep a platform and an item filter as given', () => {
    expect(
      salesByItemSearchSchema.parse({ platform: 'tiktok', item: 'a1' }),
    ).toEqual({ platform: 'tiktok', item: 'a1' });
  });
});
