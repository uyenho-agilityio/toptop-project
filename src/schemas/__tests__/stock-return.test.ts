import { describe, expect, it } from 'vitest';
import { resolveReturnInputSchema } from '../stock-return';

// Resolving a return (spec m3-inventory Q-STK-5; design Q6). Damaged needs a reason from the
// list; a note is needed only for the reason "other".
describe('resolveReturnInputSchema', () => {
  it('should accept Sellable with no reason or note', () => {
    expect(
      resolveReturnInputSchema.safeParse({ choice: 'sellable' }).success,
    ).toBe(true);
  });

  it('should refuse Damaged without a reason', () => {
    const result = resolveReturnInputSchema.safeParse({ choice: 'damaged' });
    expect(result.success).toBe(false);
  });

  it('should accept Damaged with a listed reason and no note', () => {
    expect(
      resolveReturnInputSchema.safeParse({
        choice: 'damaged',
        reasonCode: 'damaged_in_transit',
      }).success,
    ).toBe(true);
  });

  it('should refuse Damaged with reason "other" and no note', () => {
    const result = resolveReturnInputSchema.safeParse({
      choice: 'damaged',
      reasonCode: 'other',
    });
    expect(result.success).toBe(false);
  });
});
