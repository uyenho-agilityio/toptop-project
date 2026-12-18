import { describe, expect, it } from 'vitest';
import { returnCostOf } from '../return-cost';

// The return cost of one order is its settlement total in the income file (T-140, spec
// m4-profit-engine.md Q-PRF-5, as decided for T-140). A negative total is a cost. A blank
// field counts as 0.
const row = (fields: Record<string, string>) => fields;

describe('returnCostOf', () => {
  it('should return null when the order has no settled row', () => {
    expect(returnCostOf([])).toBeNull();
  });

  it('should take the settlement total as the cost, negative when the Business bears it', () => {
    expect(returnCostOf([row({ 'Tổng số tiền quyết toán': '-12220' })])).toBe(
      -12_220,
    );
  });

  it('should not add the fee and refund columns one by one', () => {
    expect(
      returnCostOf([
        row({
          'Tổng số tiền quyết toán': '40000',
          'Phí vận chuyển của người bán': '40000',
          'Hoàn tiền chương trình đảm bảo': '40000',
        }),
      ]),
    ).toBe(40_000);
  });

  it('should sum every settled row of the order', () => {
    expect(
      returnCostOf([
        row({ 'Tổng số tiền quyết toán': '-20000' }),
        row({ 'Tổng số tiền quyết toán': '-10000' }),
      ]),
    ).toBe(-30_000);
  });

  it('should treat a blank total as 0', () => {
    expect(returnCostOf([row({ 'Tổng số tiền quyết toán': '' })])).toBe(0);
  });
});
