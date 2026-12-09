import { describe, expect, it } from 'vitest';
import {
  inventoryAttributesSchema,
  inventoryOptionNamesSchema,
  inventoryOptionValuesSchema,
  inventoryPurchaseUnitSchema,
} from '../product-attributes';

describe('inventoryOptionNamesSchema', () => {
  it('should accept up to three variant names and trim them', () => {
    expect(inventoryOptionNamesSchema.parse([' Size ', 'Colour'])).toEqual([
      'Size',
      'Colour',
    ]);
  });

  it('should accept no variant names at all', () => {
    expect(inventoryOptionNamesSchema.parse([])).toEqual([]);
  });

  it('should refuse more than three variant names', () => {
    expect(
      inventoryOptionNamesSchema.safeParse(['A', 'B', 'C', 'D']).success,
    ).toBe(false);
  });

  it('should refuse a blank name and two names that match ignoring case', () => {
    expect(inventoryOptionNamesSchema.safeParse(['  ']).success).toBe(false);
    expect(
      inventoryOptionNamesSchema.safeParse(['Size', ' size ']).success,
    ).toBe(false);
  });
});

describe('inventoryOptionValuesSchema', () => {
  it('should trim the values and refuse more than three', () => {
    expect(inventoryOptionValuesSchema.parse([' M ', 'Red'])).toEqual([
      'M',
      'Red',
    ]);
    expect(
      inventoryOptionValuesSchema.safeParse(['1', '2', '3', '4']).success,
    ).toBe(false);
  });

  it('should refuse a blank value', () => {
    expect(inventoryOptionValuesSchema.safeParse(['M', ' ']).success).toBe(
      false,
    );
  });
});

describe('inventoryPurchaseUnitSchema', () => {
  it('should accept no purchase unit', () => {
    expect(inventoryPurchaseUnitSchema.parse(null)).toBeNull();
  });

  it('should accept a name and a whole conversion factor', () => {
    expect(
      inventoryPurchaseUnitSchema.parse({ name: ' Box ', factor: 12 }),
    ).toEqual({ name: 'Box', factor: 12 });
  });

  it('should refuse a factor that is zero, fractional or missing', () => {
    expect(
      inventoryPurchaseUnitSchema.safeParse({ name: 'Box', factor: 0 }).success,
    ).toBe(false);
    expect(
      inventoryPurchaseUnitSchema.safeParse({ name: 'Box', factor: 1.5 })
        .success,
    ).toBe(false);
    expect(inventoryPurchaseUnitSchema.safeParse({ name: 'Box' }).success).toBe(
      false,
    );
  });
});

describe('inventoryAttributesSchema', () => {
  it('should default to quantity-only tracking, no lead time, and safety stock 0', () => {
    expect(inventoryAttributesSchema.parse({})).toEqual({
      trackingMode: 'quantity',
      optionNames: [],
      optionValues: [],
      purchaseUnit: null,
      leadTimeDays: null,
      safetyStock: 0,
      reorderLevel: null,
    });
  });

  it('should accept each tracking mode from the dropdown', () => {
    for (const trackingMode of ['quantity', 'lot', 'serial'])
      expect(
        inventoryAttributesSchema.parse({ trackingMode }).trackingMode,
      ).toBe(trackingMode);
  });

  it('should refuse a tracking mode outside the dropdown', () => {
    expect(
      inventoryAttributesSchema.safeParse({ trackingMode: 'batch' }).success,
    ).toBe(false);
  });

  it('should refuse a negative lead time, safety stock or reorder level', () => {
    expect(
      inventoryAttributesSchema.safeParse({ leadTimeDays: -1 }).success,
    ).toBe(false);
    expect(
      inventoryAttributesSchema.safeParse({ safetyStock: -1 }).success,
    ).toBe(false);
    expect(
      inventoryAttributesSchema.safeParse({ reorderLevel: -1 }).success,
    ).toBe(false);
  });

  it('should accept a lead time, safety stock and reorder level in whole numbers', () => {
    expect(
      inventoryAttributesSchema.parse({
        leadTimeDays: 5,
        safetyStock: 20,
        reorderLevel: 40,
      }),
    ).toMatchObject({ leadTimeDays: 5, safetyStock: 20, reorderLevel: 40 });
  });
});
