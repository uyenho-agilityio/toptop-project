import { describe, expect, it } from 'vitest';
import { movementFilterSchema, reportSectionSchema } from '../inventory-report';

describe('reportSectionSchema', () => {
  it('should default to the low-stock section when the section is missing', () => {
    expect(reportSectionSchema.parse(undefined)).toBe('low');
  });

  it('should reject a section that is not in the list', () => {
    expect(() => reportSectionSchema.parse('profit')).toThrow();
  });
});

describe('movementFilterSchema', () => {
  it('should treat blank values as no filter', () => {
    const parsed = movementFilterSchema.parse({
      type: '',
      from: '',
      to: '',
      q: '',
      page: '',
    });

    expect(parsed).toEqual({
      type: undefined,
      from: undefined,
      to: undefined,
      q: undefined,
      page: 1,
      pageSize: 15,
    });
  });

  it('should accept a movement type and a date range', () => {
    const parsed = movementFilterSchema.parse({
      type: 'sale',
      from: '2026-12-01',
      to: '2026-12-14',
    });

    expect(parsed.type).toBe('sale');
    expect(parsed.from).toBe('2026-12-01');
    expect(parsed.to).toBe('2026-12-14');
  });

  it('should reject a movement type that is not in the ledger list', () => {
    expect(() => movementFilterSchema.parse({ type: 'theft' })).toThrow();
  });

  it('should reject a date that is not yyyy-mm-dd', () => {
    expect(() => movementFilterSchema.parse({ from: '14/12/2026' })).toThrow();
  });

  it('should reject a range that ends before it starts', () => {
    expect(() =>
      movementFilterSchema.parse({ from: '2026-12-14', to: '2026-12-01' }),
    ).toThrow();
  });

  it('should trim the item search text and cap it at 80 characters', () => {
    expect(movementFilterSchema.parse({ q: '  ao  ' }).q).toBe('ao');
    expect(() => movementFilterSchema.parse({ q: 'x'.repeat(81) })).toThrow();
  });
});
