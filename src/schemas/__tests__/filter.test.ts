import { describe, expect, it } from 'vitest';
import { filterParamsSchema } from '../filter';

const SHOP_ID = '00000000-0000-4000-8000-000000000001';

describe('filterParamsSchema', () => {
  it('should keep a known platform and a shop id', () => {
    expect(
      filterParamsSchema.parse({ platform: 'shopee', shop: SHOP_ID }),
    ).toEqual({ platform: 'shopee', shop: SHOP_ID });
  });

  it('should turn an unknown or foreign platform into All (undefined)', () => {
    expect(filterParamsSchema.parse({ platform: 'lazada' }).platform).toBe(
      undefined,
    );
    expect(filterParamsSchema.parse({ platform: 'SHOPEE' }).platform).toBe(
      undefined,
    );
  });

  it('should turn a shop value that is not an id into All (undefined)', () => {
    expect(filterParamsSchema.parse({ shop: 'shop-1' }).shop).toBe(undefined);
    expect(filterParamsSchema.parse({ shop: '' }).shop).toBe(undefined);
  });

  it('should accept missing params as All', () => {
    expect(filterParamsSchema.parse({})).toEqual({});
  });
});
