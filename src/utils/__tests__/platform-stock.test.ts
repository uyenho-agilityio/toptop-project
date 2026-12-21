import { describe, expect, it } from 'vitest';
import {
  comboStockOf,
  differenceOf,
  warehouseTotalOf,
} from '../platform-stock';

// Reference stock from a platform product file (T-156, spec m3-catalog, Q-MAP-5, Q4, Q8).
// Each warehouse is a `warehouse_quantity/<id>` cell. A blank cell is "no figure", not 0.

describe('warehouseTotalOf', () => {
  it('should sum the filled warehouse cells', () => {
    expect(
      warehouseTotalOf({
        'warehouse_quantity/1': '100',
        'warehouse_quantity/2': '25',
      }),
    ).toBe(125);
  });

  it('should not count a blank warehouse cell as 0', () => {
    expect(
      warehouseTotalOf({
        'warehouse_quantity/1': '',
        'warehouse_quantity/2': '25',
      }),
    ).toBe(25);
  });

  it('should return null when every warehouse cell is blank', () => {
    expect(
      warehouseTotalOf({
        'warehouse_quantity/1': '',
        'warehouse_quantity/2': '  ',
      }),
    ).toBeNull();
  });

  it('should ignore the price and other columns', () => {
    expect(
      warehouseTotalOf({ price: '4500000', 'warehouse_quantity/1': '3' }),
    ).toBe(3);
  });

  it('should return null when the row has no warehouse column or no raw row', () => {
    expect(warehouseTotalOf({ price: '4500000' })).toBeNull();
    expect(warehouseTotalOf(null)).toBeNull();
  });
});

describe('comboStockOf', () => {
  it('should give the combos the lines can make, from the lowest line', () => {
    // 9 of item A make 4 combos of 2; 5 of item B make 5 combos of 1; the lowest is 4.
    expect(
      comboStockOf([
        { quantity: 2, stock: 9 },
        { quantity: 1, stock: 5 },
      ]),
    ).toBe(4);
  });

  it('should return null when a line has no counted stock', () => {
    expect(
      comboStockOf([
        { quantity: 2, stock: 9 },
        { quantity: 1, stock: null },
      ]),
    ).toBeNull();
  });
});

describe('differenceOf', () => {
  it('should give the reference minus the app stock', () => {
    expect(differenceOf(125, 120)).toBe(5);
  });

  it('should return null when either figure is missing', () => {
    expect(differenceOf(null, 120)).toBeNull();
    expect(differenceOf(125, null)).toBeNull();
  });
});
