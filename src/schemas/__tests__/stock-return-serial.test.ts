import { describe, expect, it } from 'vitest';
import { resolveReturnInputSchema } from '../stock-return';

describe('resolveReturnInputSchema serials', () => {
  it('should default the serial list to empty for a return of quantity items', () => {
    const parsed = resolveReturnInputSchema.parse({ choice: 'sellable' });

    expect(parsed.serials).toEqual([]);
  });

  it('should accept the returned serials with a damaged choice', () => {
    const parsed = resolveReturnInputSchema.parse({
      choice: 'damaged',
      reasonCode: 'expired',
      serials: ['860000000001'],
    });

    expect(parsed.serials).toEqual(['860000000001']);
  });

  it('should refuse a serial longer than 40 characters', () => {
    const result = resolveReturnInputSchema.safeParse({
      choice: 'sellable',
      serials: ['S'.repeat(41)],
    });

    expect(result.success).toBe(false);
  });
});
