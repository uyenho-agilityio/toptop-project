import { describe, expect, it } from 'vitest';
import { feeCheckSearchSchema } from '../fee-check';

// The URL params of the fee check (T-144). The period is required and must be a day; the page
// falls back to page 1 of 20 when a param is missing or bad.

describe('feeCheckSearchSchema', () => {
  it('should keep a valid period and default to page 1 of 20', () => {
    expect(
      feeCheckSearchSchema.parse({ from: '2026-11-10', to: '2026-11-16' }),
    ).toEqual({
      from: '2026-11-10',
      to: '2026-11-16',
      page: 1,
      pageSize: 20,
    });
  });

  it('should reject a period that is not a day', () => {
    expect(() =>
      feeCheckSearchSchema.parse({ from: '10/11/2026', to: '2026-11-16' }),
    ).toThrow();
  });

  it('should reject a day that does not exist', () => {
    expect(() =>
      feeCheckSearchSchema.parse({ from: '2026-13-45', to: '2026-11-16' }),
    ).toThrow();
  });

  it('should fall back to page 1 when the page is not a positive number', () => {
    expect(
      feeCheckSearchSchema.parse({
        from: '2026-11-10',
        to: '2026-11-16',
        page: '0',
      }).page,
    ).toBe(1);
  });
});
