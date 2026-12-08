import { describe, expect, it } from 'vitest';
import { IMPORT_MAX_BYTES } from '@/constants';
import { importOrdersInputSchema } from '../import';

// The body of an orders import (T-37, spec m2-import-entry, Q-IMP-2). The server checks
// the file again after this schema: the browser's copy is not trusted.

const SHOP_ID = '0f0c2c3e-6a4b-4a57-9d2e-1f6f3a2b9c11';

const validBody = (overrides: Record<string, unknown> = {}) => ({
  shopId: SHOP_ID,
  fileName: 'orders.csv',
  fileSize: 120,
  text: 'Order ID,Quantity\nFAKE-1,2',
  ...overrides,
});

describe('importOrdersInputSchema', () => {
  it('should accept a shop, a file name, its size and its text', () => {
    expect(importOrdersInputSchema.safeParse(validBody()).success).toBe(true);
  });

  it('should refuse a shop id that is not an id', () => {
    expect(
      importOrdersInputSchema.safeParse(validBody({ shopId: 'shop-1' }))
        .success,
    ).toBe(false);
  });

  it('should refuse a file larger than the import limit', () => {
    expect(
      importOrdersInputSchema.safeParse(
        validBody({ fileSize: IMPORT_MAX_BYTES + 1 }),
      ).success,
    ).toBe(false);
  });

  it('should refuse an empty text', () => {
    expect(
      importOrdersInputSchema.safeParse(validBody({ text: '' })).success,
    ).toBe(false);
  });

  it('should refuse a blank file name', () => {
    expect(
      importOrdersInputSchema.safeParse(validBody({ fileName: '   ' })).success,
    ).toBe(false);
  });

  it('should accept the sheet of an xlsx file, and no sheet for a csv file', () => {
    expect(
      importOrdersInputSchema.safeParse(
        validBody({ fileName: 'orders.xlsx', sheet: 'Orders' }),
      ).success,
    ).toBe(true);
    expect(
      importOrdersInputSchema.safeParse(validBody({ sheet: null })).success,
    ).toBe(true);
  });

  it('should refuse a sheet name that is blank', () => {
    expect(
      importOrdersInputSchema.safeParse(validBody({ sheet: '  ' })).success,
    ).toBe(false);
  });

  it('should drop the keys the schema does not name', () => {
    const parsed = importOrdersInputSchema.parse(
      validBody({ businessId: 'biz-b', importedBy: 'someone' }),
    );

    expect(parsed).not.toHaveProperty('businessId');
    expect(parsed).not.toHaveProperty('importedBy');
  });

  it('should accept the shop confirmation flag, and refuse a flag that is not true or false', () => {
    expect(
      importOrdersInputSchema.safeParse({ ...validBody(), confirmShop: true })
        .success,
    ).toBe(true);
    expect(
      importOrdersInputSchema.safeParse({ ...validBody(), confirmShop: 'yes' })
        .success,
    ).toBe(false);
  });
});
