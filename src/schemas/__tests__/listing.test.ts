import { describe, expect, it } from 'vitest';
import { confirmListingsInputSchema } from '../listing';

const LISTING_ID = '11111111-1111-4111-8111-111111111111';
const SKU_ID = '22222222-2222-4222-8222-222222222222';

describe('confirmListingsInputSchema', () => {
  it('should accept a single-item confirmation with its unit and no components', () => {
    const parsed = confirmListingsInputSchema.parse({
      action: 'single',
      listingIds: [LISTING_ID],
      components: [],
      unit: 'cai',
    });

    expect(parsed).toEqual({
      action: 'single',
      listingIds: [LISTING_ID],
      components: [],
      unit: 'cai',
    });
  });

  it('should reject a single-item confirmation without a unit', () => {
    expect(() =>
      confirmListingsInputSchema.parse({
        action: 'single',
        listingIds: [LISTING_ID],
        components: [],
      }),
    ).toThrow();
  });
});

describe('confirmListingsInputSchema components', () => {
  it('should reject a component whose quantity is not a whole number above zero', () => {
    expect(() =>
      confirmListingsInputSchema.parse({
        action: 'combo',
        listingIds: [LISTING_ID],
        components: [{ skuId: SKU_ID, quantity: 0 }],
      }),
    ).toThrow();
  });

  it('should reject a combo with no component', () => {
    expect(() =>
      confirmListingsInputSchema.parse({
        action: 'combo',
        listingIds: [LISTING_ID],
        components: [],
      }),
    ).toThrow();
  });

  it('should reject a link to an existing item that names more than one item', () => {
    expect(() =>
      confirmListingsInputSchema.parse({
        action: 'link',
        listingIds: [LISTING_ID],
        components: [
          { skuId: SKU_ID, quantity: 1 },
          { skuId: SKU_ID, quantity: 1 },
        ],
      }),
    ).toThrow();
  });

  it('should reject a combo or a link over more than one listing (bulk is for single items only)', () => {
    expect(() =>
      confirmListingsInputSchema.parse({
        action: 'combo',
        listingIds: [LISTING_ID, LISTING_ID],
        components: [{ skuId: SKU_ID, quantity: 1 }],
      }),
    ).toThrow();
  });
});
