import { describe, expect, it } from 'vitest';
import { supplierAnalysisQuerySchema } from '../supplier-analysis';

describe('supplierAnalysisQuerySchema', () => {
  it('should default to the weekly period and the first page of every list when the URL has none', () => {
    const parsed = supplierAnalysisQuerySchema.parse({});

    expect(parsed).toEqual({
      period: 'weekly',
      from: undefined,
      to: undefined,
      item: undefined,
      supplierPage: 1,
      supplierPageSize: 15,
      historyPage: 1,
      historyPageSize: 15,
      latestPage: 1,
      latestPageSize: 15,
    });
  });

  it('should accept the custom period with its dates', () => {
    const parsed = supplierAnalysisQuerySchema.parse({
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-14',
    });

    expect(parsed.period).toBe('custom');
    expect(parsed.from).toBe('2026-12-01');
    expect(parsed.to).toBe('2026-12-14');
  });

  it('should treat a blank period, date or item as no value', () => {
    const parsed = supplierAnalysisQuerySchema.parse({
      period: '',
      from: '',
      to: '',
      item: '',
    });

    expect(parsed.period).toBe('weekly');
    expect(parsed.from).toBeUndefined();
    expect(parsed.item).toBeUndefined();
  });

  it('should reject a period that is not in the list', () => {
    expect(() =>
      supplierAnalysisQuerySchema.parse({ period: 'yearly' }),
    ).toThrow();
  });

  it('should reject a date that is not yyyy-mm-dd', () => {
    expect(() =>
      supplierAnalysisQuerySchema.parse({ from: '01/12/2026' }),
    ).toThrow();
  });

  it('should reject an item id that is not a uuid', () => {
    expect(() =>
      supplierAnalysisQuerySchema.parse({ item: 'not-a-uuid' }),
    ).toThrow();
  });

  it('should reject a page size that is not one of the list sizes', () => {
    expect(() =>
      supplierAnalysisQuerySchema.parse({ latestPageSize: '7' }),
    ).toThrow();
  });
});
