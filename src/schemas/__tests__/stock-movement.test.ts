import { describe, expect, it } from 'vitest';
import {
  manualMovementInputSchema,
  reverseMovementInputSchema,
} from '../stock-movement';

// A manual stock movement (T-72, spec m3-inventory "Receipts, issues, adjustments", Q-STK-4).
// Quantity is a non-zero whole number, a reason is required except for a count, "Other"
// needs a note, and the date may not be in the future.
const base = { skuId: 'sku-1', effectiveDate: '2026-12-01' };

describe('manualMovementInputSchema', () => {
  it('should accept a receipt with a reason from the list', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'receipt',
      unitCost: 100_000,
      quantity: 5,
      reasonCode: 'supplier_short',
    });
    expect(parsed.success).toBe(true);
  });

  it('should refuse a zero quantity on a receipt', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'receipt',
      unitCost: 100_000,
      quantity: 0,
      reasonCode: 'supplier_short',
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse a manual movement with no reason', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'damage',
      quantity: -2,
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse "Other" without a note and accept it with one', () => {
    const withoutNote = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'other_issue',
      quantity: -1,
      reasonCode: 'other',
    });
    const withNote = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'other_issue',
      quantity: -1,
      reasonCode: 'other',
      note: 'Box dropped at the warehouse',
    });
    expect(withoutNote.success).toBe(false);
    expect(withNote.success).toBe(true);
  });

  it('should refuse a movement type that is not entered by hand', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'sale',
      quantity: -1,
      reasonCode: 'lost',
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse an effective date in the future', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      effectiveDate: '2999-01-01',
      movementType: 'adjustment',
      quantity: 1,
      reasonCode: 'found_on_recount',
    });
    expect(parsed.success).toBe(false);
  });

  it('should accept a stock count with no reason, where quantity is the counted figure', () => {
    const parsed = manualMovementInputSchema.safeParse({
      ...base,
      movementType: 'count',
      quantity: 0,
    });
    expect(parsed.success).toBe(true);
  });
});

// A reversal (T-72, Q-STK-2) needs a reason from the list, and a note when the reason is "Other".
describe('reverseMovementInputSchema', () => {
  it('should accept a reason from the list', () => {
    const parsed = reverseMovementInputSchema.safeParse({
      reasonCode: 'lost',
    });
    expect(parsed.success).toBe(true);
  });

  it('should refuse "Other" without a note', () => {
    const parsed = reverseMovementInputSchema.safeParse({
      reasonCode: 'other',
      note: '   ',
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse a reason outside the list', () => {
    const parsed = reverseMovementInputSchema.safeParse({
      reasonCode: 'made_up',
    });
    expect(parsed.success).toBe(false);
  });

  it('should refuse a receipt without a unit cost (T-27)', () => {
    const result = manualMovementInputSchema.safeParse({
      skuId: 'sku-1',
      movementType: 'receipt',
      quantity: 5,
      reasonCode: 'supplier_short',
      effectiveDate: '2026-12-01',
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(issue => issue.path[0] === 'unitCost'),
    ).toBe(true);
  });
});
