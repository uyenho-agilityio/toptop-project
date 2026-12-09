import { describe, expect, it } from 'vitest';
import {
  createSupplierInputSchema,
  updateSupplierInputSchema,
} from '../supplier';

// Suppliers (T-76, spec m3-suppliers). The same rules run in the form and on the server.

describe('createSupplierInputSchema', () => {
  it('should accept a name alone, with every other field empty', () => {
    const parsed = createSupplierInputSchema.parse({ name: 'Xuong May Minh' });

    expect(parsed).toEqual({
      name: 'Xuong May Minh',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      notes: '',
      leadTimeDays: null,
      creditDays: null,
    });
  });

  it('should trim every text field', () => {
    const parsed = createSupplierInputSchema.parse({
      name: '  Xuong May Minh  ',
      contactPerson: ' Anh Minh ',
      phone: ' 0909 123 456 ',
      email: ' minh@example.com ',
      address: ' 12 Le Loi ',
      notes: ' Giao hang buoi sang ',
    });

    expect(parsed).toMatchObject({
      name: 'Xuong May Minh',
      contactPerson: 'Anh Minh',
      phone: '0909 123 456',
      email: 'minh@example.com',
      address: '12 Le Loi',
      notes: 'Giao hang buoi sang',
    });
  });

  it('should refuse a missing or blank name, since a supplier always has one', () => {
    expect(createSupplierInputSchema.safeParse({ name: '  ' }).success).toBe(
      false,
    );
    expect(createSupplierInputSchema.safeParse({}).success).toBe(false);
  });

  it('should refuse a name longer than 120 characters', () => {
    const result = createSupplierInputSchema.safeParse({
      name: 'a'.repeat(121),
    });

    expect(result.success).toBe(false);
  });

  it('should accept a phone with digits, spaces, dots, dashes and a leading plus', () => {
    for (const phone of ['0909123456', '+84 909.123-456']) {
      expect(
        createSupplierInputSchema.safeParse({ name: 'NCC', phone }).success,
      ).toBe(true);
    }
  });

  it('should refuse a phone with letters or symbols', () => {
    for (const phone of ['09a9', '(028) 3822', '0909 + 1']) {
      expect(
        createSupplierInputSchema.safeParse({ name: 'NCC', phone }).success,
      ).toBe(false);
    }
  });

  it('should refuse an email that is not an address', () => {
    expect(
      createSupplierInputSchema.safeParse({
        name: 'NCC',
        email: 'minh.example',
      }).success,
    ).toBe(false);
  });

  it('should refuse a lead time or credit days that is negative, fractional, above 365 or not a number', () => {
    for (const value of [-1, 2.5, 366, '7']) {
      expect(
        createSupplierInputSchema.safeParse({
          name: 'NCC',
          leadTimeDays: value,
        }).success,
      ).toBe(false);
      expect(
        createSupplierInputSchema.safeParse({ name: 'NCC', creditDays: value })
          .success,
      ).toBe(false);
    }
  });

  it('should accept a lead time and credit days of 0 and 365', () => {
    const parsed = createSupplierInputSchema.parse({
      name: 'NCC',
      leadTimeDays: 0,
      creditDays: 365,
    });

    expect(parsed).toMatchObject({ leadTimeDays: 0, creditDays: 365 });
  });

  it('should refuse a field that is not in the schema', () => {
    expect(
      createSupplierInputSchema.safeParse({ name: 'NCC', status: 'inactive' })
        .success,
    ).toBe(false);
  });
});

describe('updateSupplierInputSchema', () => {
  it('should accept any one field to change', () => {
    expect(updateSupplierInputSchema.parse({ creditDays: 30 })).toEqual({
      creditDays: 30,
    });
  });

  it('should accept an empty text field, which clears it', () => {
    expect(updateSupplierInputSchema.parse({ phone: '' })).toEqual({
      phone: '',
    });
  });

  it('should accept a status to deactivate or reactivate the supplier', () => {
    expect(updateSupplierInputSchema.parse({ status: 'inactive' })).toEqual({
      status: 'inactive',
    });
    expect(updateSupplierInputSchema.parse({ status: 'active' })).toEqual({
      status: 'active',
    });
  });

  it('should refuse a status other than active or inactive', () => {
    expect(
      updateSupplierInputSchema.safeParse({ status: 'deleted' }).success,
    ).toBe(false);
  });

  it('should refuse an empty change', () => {
    expect(updateSupplierInputSchema.safeParse({}).success).toBe(false);
  });

  it('should refuse a blank name, since a supplier always has one', () => {
    expect(updateSupplierInputSchema.safeParse({ name: '  ' }).success).toBe(
      false,
    );
  });
});
