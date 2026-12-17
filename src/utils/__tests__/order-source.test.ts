import { describe, expect, it } from 'vitest';
import { orderSource } from '../order-source';

// The source of an order (T-55, design.md "Source rule 2026-12-17"): every order from the
// order file is organic. A hand-entered order has no source. Affiliate comes from a
// separate affiliate file (a later ticket), and ads is never set from a file.
describe('orderSource', () => {
  it('should return no source for a hand-entered order', () => {
    expect(orderSource(true)).toBeNull();
  });

  it('should return organic for every order from the order file', () => {
    expect(orderSource(false)).toBe('organic');
  });

  it('should never return ads or affiliate for a file order', () => {
    expect(orderSource(false)).not.toBe('ads');
    expect(orderSource(false)).not.toBe('affiliate');
  });
});
