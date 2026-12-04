import { describe, expect, it } from 'vitest';
import { filterParamsSchema, overviewInputSchema } from '../filter';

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

describe('overviewInputSchema', () => {
  const valid = {
    current: { from: '2026-11-17', to: '2026-11-23' },
    previous: { from: '2026-11-10', to: '2026-11-16' },
    shopIds: [SHOP_ID],
  };

  it('should accept two day ranges and shop ids', () => {
    expect(overviewInputSchema.parse(valid)).toEqual(valid);
  });

  it('should accept an empty shop list (no shop chosen)', () => {
    expect(
      overviewInputSchema.safeParse({ ...valid, shopIds: [] }).success,
    ).toBe(true);
  });

  it('should reject a shop id that is not a uuid', () => {
    expect(
      overviewInputSchema.safeParse({ ...valid, shopIds: ["x' or 1=1 --"] })
        .success,
    ).toBe(false);
  });

  it('should reject a day that is not a real calendar day', () => {
    expect(
      overviewInputSchema.safeParse({
        ...valid,
        current: { from: '2026-13-45', to: '2026-11-23' },
      }).success,
    ).toBe(false);
  });

  it('should reject a day in another format', () => {
    expect(
      overviewInputSchema.safeParse({
        ...valid,
        previous: { from: '2026-11-10T00:00', to: '2026-11-16' },
      }).success,
    ).toBe(false);
  });
});
