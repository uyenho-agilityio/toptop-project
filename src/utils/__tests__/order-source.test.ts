import { describe, expect, it } from 'vitest';
import { orderSource } from '../order-source';

// The source of an order (T-55, design.md "Agreed 2026-12-17"): from the Creator Handle
// of the file, not from the Order Channel. A hand-entered order has no source. A file
// order with no handle, or with the shop's own handle (its livestream), is organic.
// Any other handle is a creator's, so the order is affiliate. Ads is never set here.
describe('orderSource', () => {
  it('should return no source for a hand-entered order', () => {
    expect(
      orderSource({
        isManual: true,
        creatorHandle: null,
        shopName: 'Shop Mau',
      }),
    ).toBeNull();
  });

  it('should return organic for a file order with an empty creator handle', () => {
    expect(
      orderSource({
        isManual: false,
        creatorHandle: null,
        shopName: 'Shop Mau',
      }),
    ).toBe('organic');
  });

  it('should return organic when the creator handle is the shop name', () => {
    expect(
      orderSource({
        isManual: false,
        creatorHandle: ' shop mau ',
        shopName: 'Shop Mau',
      }),
    ).toBe('organic');
  });

  it('should return affiliate when the creator handle is another creator', () => {
    expect(
      orderSource({
        isManual: false,
        creatorHandle: 'nguoi_sang_tao',
        shopName: 'Shop Mau',
      }),
    ).toBe('affiliate');
  });

  it('should never return ads for a file order', () => {
    expect(
      orderSource({
        isManual: false,
        creatorHandle: 'nguoi_sang_tao',
        shopName: 'Shop Mau',
      }),
    ).not.toBe('ads');
  });
});
