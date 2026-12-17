import { describe, expect, it } from 'vitest';
import { orderLineValue } from '../order-list';

describe('orderLineValue', () => {
  it('should be quantity times price minus the discount', () => {
    expect(
      orderLineValue({ quantity: 2, price: 150_000, discount: 20_000 }),
    ).toBe(280_000);
  });

  it('should equal quantity times price when there is no discount', () => {
    expect(orderLineValue({ quantity: 1, price: 99_000, discount: 0 })).toBe(
      99_000,
    );
  });
});
