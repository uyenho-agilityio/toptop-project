import { describe, expect, it } from 'vitest';
import {
  createShopInputSchema,
  shopIdSchema,
  updateShopInputSchema,
} from '../shop';

describe('createShopInputSchema', () => {
  it('should accept a name and one of the two platforms', () => {
    expect(
      createShopInputSchema.parse({
        name: 'Hoa Mai TikTok',
        platform: 'tiktok_shop',
      }),
    ).toEqual({ name: 'Hoa Mai TikTok', platform: 'tiktok_shop' });
    expect(
      createShopInputSchema.safeParse({
        name: 'Hoa Mai Shopee',
        platform: 'shopee',
      }).success,
    ).toBe(true);
  });

  it('should trim the surrounding spaces of the name', () => {
    expect(
      createShopInputSchema.parse({ name: '  Hoa Mai  ', platform: 'shopee' })
        .name,
    ).toBe('Hoa Mai');
  });

  it('should refuse a name that is empty or only spaces', () => {
    expect(
      createShopInputSchema.safeParse({ name: '   ', platform: 'shopee' })
        .success,
    ).toBe(false);
  });

  it('should accept a name of 80 characters and refuse 81', () => {
    expect(
      createShopInputSchema.safeParse({
        name: 'a'.repeat(80),
        platform: 'shopee',
      }).success,
    ).toBe(true);
    expect(
      createShopInputSchema.safeParse({
        name: 'a'.repeat(81),
        platform: 'shopee',
      }).success,
    ).toBe(false);
  });

  it('should refuse a platform that is not one of the two', () => {
    expect(
      createShopInputSchema.safeParse({ name: 'Hoa Mai', platform: 'lazada' })
        .success,
    ).toBe(false);
  });

  it('should refuse a request with fields it does not know, such as a status', () => {
    expect(
      createShopInputSchema.safeParse({
        name: 'Hoa Mai',
        platform: 'shopee',
        status: 'inactive',
      }).success,
    ).toBe(false);
  });
});

describe('updateShopInputSchema', () => {
  it('should accept a new name on its own', () => {
    expect(updateShopInputSchema.parse({ name: ' New name ' })).toEqual({
      name: 'New name',
    });
  });

  it('should accept a status on its own', () => {
    expect(updateShopInputSchema.parse({ status: 'inactive' })).toEqual({
      status: 'inactive',
    });
  });

  it('should refuse a change of platform, which cannot change (Q-SHOP-1)', () => {
    expect(
      updateShopInputSchema.safeParse({ name: 'Hoa Mai', platform: 'shopee' })
        .success,
    ).toBe(false);
  });

  it('should refuse an empty update and an unknown status', () => {
    expect(updateShopInputSchema.safeParse({}).success).toBe(false);
    expect(updateShopInputSchema.safeParse({ status: 'deleted' }).success).toBe(
      false,
    );
  });
});

describe('shopIdSchema', () => {
  it('should accept a UUID shop id', () => {
    expect(
      shopIdSchema.safeParse('cf4e7e12-3739-45c7-a8a9-32342dbbd254').success,
    ).toBe(true);
  });

  it('should refuse an id that is not a UUID', () => {
    expect(shopIdSchema.safeParse('not-a-shop').success).toBe(false);
  });
});
