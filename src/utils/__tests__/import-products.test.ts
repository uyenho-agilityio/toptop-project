import { describe, expect, it } from 'vitest';
import {
  checkProductRows,
  productChangeOf,
  warehousesTextOf,
  productLinesOf,
  type ProductLine,
  type StoredProduct,
} from '../import-products';
import type { ImportFileRow } from '@/types';

// Checks and classifies the rows of a TikTok Shop product file (T-135, spec
// m3-catalog, Q-MAP-1, Q-MAP-5). Each row is a map of the file's English header to
// text; the row numbers are the spreadsheet's (header on row 1, data from row 6).
const validValues = (overrides: Record<string, string> = {}) => ({
  product_id: '1700000001',
  category: 'All_Information',
  product_name: 'FAKE product name',
  product_status: 'Trên kệ(1)',
  sku_id: '1700000101',
  variation_name: 'FAKE variation',
  variation_value: 'FAKE value',
  price: '4500000',
  seller_sku: 'FAKE-CODE-1',
  'warehouse_quantity/1': '100',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): ImportFileRow => ({ row: rowNumber, values: validValues(overrides) });

const storedOf = (line: ProductLine): StoredProduct => ({
  name: line.name,
  variation: line.variation,
  sellerSku: line.sellerSku,
  price: line.price,
  status: line.status,
  warehouses: line.warehouses,
});

describe('checkProductRows', () => {
  it('should accept rows with a sku_id, a name and a whole-number price', () => {
    expect(
      checkProductRows([row(6), row(7, { sku_id: '1700000102' })]),
    ).toEqual({
      ok: true,
    });
  });

  it('should accept a blank price and a blank seller SKU', () => {
    expect(checkProductRows([row(6, { price: '', seller_sku: '' })])).toEqual({
      ok: true,
    });
  });

  it('should refuse a row with no sku_id', () => {
    const check = checkProductRows([row(6, { sku_id: '' })]);
    expect(check).toMatchObject({
      ok: false,
      problems: [{ row: 6, column: 'sku_id', reason: 'required' }],
    });
  });

  it('should refuse a row with no product name', () => {
    const check = checkProductRows([row(6, { product_name: ' ' })]);
    expect(check).toMatchObject({
      ok: false,
      problems: [{ row: 6, column: 'product_name', reason: 'required' }],
    });
  });

  it('should refuse a price that is not a whole number', () => {
    const check = checkProductRows([row(6, { price: '12.5' })]);
    expect(check).toMatchObject({
      ok: false,
      problems: [{ row: 6, column: 'price', reason: 'wholeNumber' }],
    });
  });

  it('should refuse a sku_id that appears twice, pointing at the first row', () => {
    const check = checkProductRows([row(6), row(9)]);
    expect(check).toMatchObject({
      ok: false,
      problems: [
        { row: 9, column: 'sku_id', reason: 'duplicateKey', related: 6 },
      ],
    });
  });
});

describe('productLinesOf', () => {
  it('should map a row to a platform product line, keeping the whole row in raw', () => {
    const [line] = productLinesOf([row(6)]);
    expect(line).toMatchObject({
      row: 6,
      platformSkuId: '1700000101',
      sellerSku: 'FAKE-CODE-1',
      name: 'FAKE product name',
      variation: 'FAKE value',
      price: '4500000',
      status: 'Trên kệ(1)',
    });
    expect(line.raw).toMatchObject({ product_id: '1700000001' });
  });

  it('should read a blank seller SKU and variation as null', () => {
    const [line] = productLinesOf([
      row(6, { seller_sku: '', variation_value: '' }),
    ]);
    expect(line.sellerSku).toBeNull();
    expect(line.variation).toBeNull();
  });
});

describe('productChangeOf', () => {
  const [line] = productLinesOf([row(6)]);

  it('should call a sku_id not stored yet new', () => {
    expect(productChangeOf(line, undefined)).toBe('new');
  });

  it('should call a stored product with the same values unchanged', () => {
    expect(productChangeOf(line, storedOf(line))).toBe('unchanged');
  });

  it('should call a stored product updated when its price differs', () => {
    expect(productChangeOf(line, { ...storedOf(line), price: '4000000' })).toBe(
      'updated',
    );
  });

  it('should call a stored product updated when its variation, seller SKU or status differs', () => {
    expect(
      productChangeOf(line, { ...storedOf(line), variation: 'Other' }),
    ).toBe('updated');
    expect(
      productChangeOf(line, { ...storedOf(line), sellerSku: 'OTHER' }),
    ).toBe('updated');
    expect(
      productChangeOf(line, { ...storedOf(line), status: 'Hết hàng' }),
    ).toBe('updated');
  });

  it('should call a stored product updated when its name differs', () => {
    expect(productChangeOf(line, { ...storedOf(line), name: 'Old name' })).toBe(
      'updated',
    );
  });

  it('should call a stored product without raw values updated, so the first import fills them', () => {
    expect(
      productChangeOf(line, { ...storedOf(line), price: null, status: null }),
    ).toBe('updated');
  });
});

describe('checkProductRows ids as text', () => {
  it('should refuse a product ID in scientific notation, with its row and column', () => {
    expect(checkProductRows([row(6, { product_id: '5.77E+17' })])).toEqual({
      ok: false,
      problems: [{ row: 6, column: 'product_id', reason: 'scientificId' }],
    });
  });

  it('should refuse a sku ID that is not all digits, with its row and column', () => {
    expect(checkProductRows([row(6, { sku_id: 'SKU-1' })])).toEqual({
      ok: false,
      problems: [{ row: 6, column: 'sku_id', reason: 'notDigits' }],
    });
  });
});

describe('productChangeOf warehouse cells (T-156, Q6)', () => {
  it('should mark a row updated when a warehouse cell changes', () => {
    const line = productLinesOf([row(6)])[0];
    const stored = {
      ...storedOf(line),
      warehouses: warehousesTextOf({ 'warehouse_quantity/1': '90' }),
    };
    expect(productChangeOf(line, stored)).toBe('updated');
  });

  it('should keep a row unchanged when the warehouse cells are the same', () => {
    const line = productLinesOf([row(6)])[0];
    const stored = {
      ...storedOf(line),
      warehouses: warehousesTextOf({ 'warehouse_quantity/1': '100' }),
    };
    expect(productChangeOf(line, stored)).toBe('unchanged');
  });
});
