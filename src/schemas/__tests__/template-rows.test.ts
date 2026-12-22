import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_COLUMNS,
  TEMPLATE_KINDS,
  type TemplateKind,
} from '@/constants';
import { templateRowSchemas } from '../template-rows';

// The rows of the template files (spec m3-catalog, T-39, Q-TPL-2). A template row is
// checked with the same rules as the manual entry form: a required column refuses an
// empty cell, an optional one accepts it, and a text column refuses a value over its
// limit. Input is the text a file holds; output is the typed value.

// One valid row per template, as text, the way a file holds it.
const validRows: Record<TemplateKind, Record<string, string>> = {
  inventory_items: {
    name: 'Ao thun trang',
    unit: 'cai',
    category: 'Ao',
    code: 'AO-01',
    sellingPrice: '150.000',
    status: 'active',
  },
  opening_stock: { itemCode: 'AO-01', quantity: '12', unitCost: '' },
  purchase_records: {
    recordRef: 'PO-0001',
    supplier: 'Hoa Mai Supply',
    purchaseDate: '2/12/2026',
    dueDate: '',
    itemCode: 'AO-01',
    quantity: '10',
    purchaseUnit: '',
    unitPrice: '80.000',
  },
  platform_listings: {
    platformSkuId: 'PLATFORM-41',
    sellerSku: 'AO-01_02',
    name: 'Ao so mi Combo 2',
    variation: 'Do',
    listingStatus: 'linked',
    itemCode: 'AO-01',
    quantity: '2',
  },
};

// The columns of a template, each with its key and rules (constants/template.ts).
const columnsOf = (kind: TemplateKind) => TEMPLATE_COLUMNS[kind];

describe('templateRowSchemas', () => {
  it('should have one row field for every template column', () => {
    for (const kind of TEMPLATE_KINDS) {
      const fields = Object.keys(templateRowSchemas[kind].shape).sort();
      const keys = columnsOf(kind)
        .map(column => column.key)
        .sort();

      expect(fields).toEqual(keys);
    }
  });

  it('should accept a valid row of every template', () => {
    for (const kind of TEMPLATE_KINDS) {
      const result = templateRowSchemas[kind].safeParse(validRows[kind]);

      expect(result.success).toBe(true);
    }
  });

  it('should refuse an empty required column and accept an empty optional one', () => {
    for (const kind of TEMPLATE_KINDS) {
      for (const column of columnsOf(kind)) {
        const row = { ...validRows[kind], [column.key]: '' };

        const result = templateRowSchemas[kind].safeParse(row);

        expect(result.success, `${kind}.${column.key}`).toBe(!column.required);
      }
    }
  });

  it('should refuse a text value longer than its limit', () => {
    for (const kind of TEMPLATE_KINDS) {
      for (const column of columnsOf(kind)) {
        if (column.max === undefined) continue;
        const row = {
          ...validRows[kind],
          [column.key]: 'A'.repeat(column.max + 1),
        };

        const result = templateRowSchemas[kind].safeParse(row);

        expect(result.success, `${kind}.${column.key}`).toBe(false);
      }
    }
  });

  it('should refuse a quantity below its minimum', () => {
    const negativeStock = templateRowSchemas.opening_stock.safeParse({
      ...validRows.opening_stock,
      quantity: '-1',
    });
    const zeroPurchase = templateRowSchemas.purchase_records.safeParse({
      ...validRows.purchase_records,
      quantity: '0',
    });

    expect(negativeStock.success).toBe(false);
    expect(zeroPurchase.success).toBe(false);
  });

  it('should accept a count of 0 in opening stock', () => {
    const result = templateRowSchemas.opening_stock.safeParse({
      ...validRows.opening_stock,
      quantity: '0',
    });

    expect(result.success).toBe(true);
  });

  it('should refuse a price that is not a whole amount', () => {
    const result = templateRowSchemas.inventory_items.safeParse({
      ...validRows.inventory_items,
      sellingPrice: 'mot tram',
    });

    expect(result.success).toBe(false);
  });

  it('should read the amounts and days the way the form does', () => {
    const result = templateRowSchemas.purchase_records.safeParse(
      validRows.purchase_records,
    );

    expect(result.success && result.data).toMatchObject({
      purchaseDate: '2026-12-02',
      dueDate: null,
      unitPrice: 80000,
      quantity: 10,
    });
  });

  it('should keep an empty SKU code of an item empty, so the app generates one', () => {
    const result = templateRowSchemas.inventory_items.safeParse({
      ...validRows.inventory_items,
      code: '',
    });

    expect(result.success && result.data.code).toBe('');
  });
});
