import { describe, expect, it } from 'vitest';
import { displayStock } from '../stock';

// The stock figure on screen (T-72, spec m3-inventory P-STK-1). The ledger keeps the true
// figure, but the screen never shows a negative one: the item shows 0 and the amount sold
// beyond stock is reported separately.
describe('displayStock', () => {
  it('should show the ledger figure when it is positive', () => {
    expect(displayStock(5)).toEqual({ shown: 5, beyondStock: 0 });
  });

  it('should show 0 and the amount sold beyond stock when the ledger is negative', () => {
    expect(displayStock(-3)).toEqual({ shown: 0, beyondStock: 3 });
  });

  it('should show 0 with nothing beyond stock when the ledger is zero', () => {
    expect(displayStock(0)).toEqual({ shown: 0, beyondStock: 0 });
  });
});
