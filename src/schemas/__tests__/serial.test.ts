import { describe, expect, it } from 'vitest';
import { assignSerialsInputSchema, lookupSerialQuerySchema } from '../serial';

const SKU_ID = '00000000-0000-4000-8000-0000000000b1';

describe('assignSerialsInputSchema', () => {
  it('should accept a sku and a list of serials to assign', () => {
    const parsed = assignSerialsInputSchema.parse({
      skuId: SKU_ID,
      serials: ['860000000001'],
    });

    expect(parsed.serials).toEqual(['860000000001']);
  });

  it('should refuse an empty list of serials', () => {
    const result = assignSerialsInputSchema.safeParse({
      skuId: SKU_ID,
      serials: [],
    });

    expect(result.success).toBe(false);
  });

  it('should refuse a sku that is not an id', () => {
    const result = assignSerialsInputSchema.safeParse({
      skuId: 'abc',
      serials: ['860000000001'],
    });

    expect(result.success).toBe(false);
  });
});

describe('lookupSerialQuerySchema', () => {
  it('should trim the serial typed in the lookup box', () => {
    expect(
      lookupSerialQuerySchema.parse({ serial: '  860000000001 ' }),
    ).toEqual({ serial: '860000000001' });
  });

  it('should refuse an empty serial', () => {
    expect(lookupSerialQuerySchema.safeParse({ serial: '   ' }).success).toBe(
      false,
    );
  });
});
