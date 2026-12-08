import { describe, expect, it } from 'vitest';
import type { ImportValues } from '@/types';
import { changedValuesOf } from '../import-preview-changes';

const stored: ImportValues = {
  header: { status: 'shipping', orderTime: '2026-12-01T02:00:00.000Z' },
  fields: {
    productName: 'Fake A',
    quantity: 2,
    unitPrice: 100000,
    discount: 0,
  },
};

describe('changedValuesOf', () => {
  it('should list nothing for a new row, which has no stored values', () => {
    expect(changedValuesOf(null, stored)).toEqual([]);
  });

  it('should list nothing when the values are the same', () => {
    expect(changedValuesOf(stored, stored)).toEqual([]);
  });

  it('should list each changed value with its stored and new value, in a fixed order', () => {
    const after: ImportValues = {
      header: { ...stored.header, status: 'completed' },
      fields: { ...stored.fields, quantity: 3, discount: 5000 },
    };

    expect(changedValuesOf(stored, after)).toEqual([
      { field: 'status', from: 'shipping', to: 'completed' },
      { field: 'quantity', from: 2, to: 3 },
      { field: 'discount', from: 0, to: 5000 },
    ]);
  });
});
