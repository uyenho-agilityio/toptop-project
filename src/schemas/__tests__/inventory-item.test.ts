import { describe, expect, it } from 'vitest';
import {
  createInventoryItemInputSchema,
  inventoryListSearchSchema,
  slowMovingWindowSchema,
  updateInventoryItemInputSchema,
} from '../inventory-item';

describe('createInventoryItemInputSchema', () => {
  it('should accept a name and a unit alone, with the optional fields empty', () => {
    const parsed = createInventoryItemInputSchema.parse({
      name: 'Ao so mi',
      unit: 'cai',
    });

    expect(parsed).toEqual({
      name: 'Ao so mi',
      unit: 'cai',
      category: '',
      code: '',
      sellingPrice: null,
      trackingMode: 'quantity',
      optionNames: [],
      optionValues: [],
      purchaseUnit: null,
      leadTimeDays: null,
      safetyStock: 0,
      reorderLevel: null,
    });
  });

  it('should trim the name, unit, category and code', () => {
    const parsed = createInventoryItemInputSchema.parse({
      name: '  Ao so mi  ',
      unit: ' cai ',
      category: ' Ao ',
      code: ' AO-01 ',
    });

    expect(parsed).toMatchObject({
      name: 'Ao so mi',
      unit: 'cai',
      category: 'Ao',
      code: 'AO-01',
    });
  });

  it('should refuse a missing or blank name and unit', () => {
    expect(
      createInventoryItemInputSchema.safeParse({ name: '  ', unit: 'cai' })
        .success,
    ).toBe(false);
    expect(
      createInventoryItemInputSchema.safeParse({ name: 'Ao', unit: '' })
        .success,
    ).toBe(false);
  });

  it('should refuse a name longer than 120 characters', () => {
    const result = createInventoryItemInputSchema.safeParse({
      name: 'a'.repeat(121),
      unit: 'cai',
    });

    expect(result.success).toBe(false);
  });

  it('should refuse a code with spaces or symbols', () => {
    const result = createInventoryItemInputSchema.safeParse({
      name: 'Ao',
      unit: 'cai',
      code: 'AO 01/2',
    });

    expect(result.success).toBe(false);
  });

  it('should refuse a selling price that is negative, fractional or not a number', () => {
    const base = { name: 'Ao', unit: 'cai' };

    expect(
      createInventoryItemInputSchema.safeParse({ ...base, sellingPrice: -1 })
        .success,
    ).toBe(false);
    expect(
      createInventoryItemInputSchema.safeParse({ ...base, sellingPrice: 10.5 })
        .success,
    ).toBe(false);
    expect(
      createInventoryItemInputSchema.safeParse({ ...base, sellingPrice: '150' })
        .success,
    ).toBe(false);
  });

  it('should refuse a field the schema does not know (for example a purchase price)', () => {
    const result = createInventoryItemInputSchema.safeParse({
      name: 'Ao',
      unit: 'cai',
      purchasePrice: 100,
    });

    expect(result.success).toBe(false);
  });
});

describe('updateInventoryItemInputSchema', () => {
  it('should accept one field alone', () => {
    expect(
      updateInventoryItemInputSchema.safeParse({ status: 'inactive' }).success,
    ).toBe(true);
    expect(
      updateInventoryItemInputSchema.safeParse({ sellingPrice: null }).success,
    ).toBe(true);
  });

  it('should refuse an empty change', () => {
    expect(updateInventoryItemInputSchema.safeParse({}).success).toBe(false);
  });

  it('should refuse an empty code, since a code cannot be cleared once set', () => {
    expect(updateInventoryItemInputSchema.safeParse({ code: '' }).success).toBe(
      false,
    );
  });

  it('should refuse the draft status, which only an import sets', () => {
    expect(
      updateInventoryItemInputSchema.safeParse({ status: 'draft' }).success,
    ).toBe(false);
  });
});

describe('inventoryListSearchSchema', () => {
  it('should read the filters from the URL and ignore blank values', () => {
    const parsed = inventoryListSearchSchema.parse({
      q: ' ao ',
      category: '',
      status: '',
      pending: '1',
      noStock: '',
    });

    expect(parsed).toEqual({ q: 'ao', pending: true });
  });

  it('should accept a category id or none', () => {
    const id = '5f3c3e4a-8b1c-4d2e-9a7f-1234567890ab';

    expect(inventoryListSearchSchema.parse({ category: id }).category).toBe(id);
    expect(inventoryListSearchSchema.parse({ category: 'none' }).category).toBe(
      'none',
    );
  });

  it('should refuse a category that is neither an id nor none', () => {
    expect(
      inventoryListSearchSchema.safeParse({ category: 'shirts' }).success,
    ).toBe(false);
  });

  it('should refuse a status other than active or inactive', () => {
    expect(
      inventoryListSearchSchema.safeParse({ status: 'draft' }).success,
    ).toBe(false);
  });
});

describe('inventoryListSearchSchema beyond filter', () => {
  it('should read the beyond-stock filter from the URL', () => {
    expect(inventoryListSearchSchema.parse({ beyond: '1' }).beyond).toBe(true);
    expect(inventoryListSearchSchema.parse({ beyond: '' }).beyond).toBe(
      undefined,
    );
  });
});

describe('slowMovingWindowSchema', () => {
  it('should accept 30, 60 or 90 days and default to 30 when missing', () => {
    expect(slowMovingWindowSchema.parse(undefined)).toBe(30);
    expect(slowMovingWindowSchema.parse('60')).toBe(60);
    expect(slowMovingWindowSchema.parse('90')).toBe(90);
  });

  it('should refuse any other number of days', () => {
    expect(slowMovingWindowSchema.safeParse('45').success).toBe(false);
    expect(slowMovingWindowSchema.safeParse('abc').success).toBe(false);
  });
});

describe('inventoryListSearchSchema paging', () => {
  it('should read the page and the rows per page from the URL', () => {
    const parsed = inventoryListSearchSchema.parse({
      page: '3',
      pageSize: '20',
    });

    expect(parsed.page).toBe(3);
    expect(parsed.pageSize).toBe(20);
  });

  it('should leave the paging out when it is blank', () => {
    const parsed = inventoryListSearchSchema.parse({ page: '', pageSize: '' });

    expect(parsed.page).toBeUndefined();
    expect(parsed.pageSize).toBeUndefined();
  });

  it('should refuse a page size that is not 5, 10, 15 or 20', () => {
    expect(inventoryListSearchSchema.safeParse({ pageSize: '7' }).success).toBe(
      false,
    );
  });

  it('should refuse a page below 1', () => {
    expect(inventoryListSearchSchema.safeParse({ page: '0' }).success).toBe(
      false,
    );
  });
});
