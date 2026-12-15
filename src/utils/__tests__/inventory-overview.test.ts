import { describe, expect, it } from 'vitest';
import {
  isLowStock,
  isOutOfStock,
  isSlowMoving,
  summarizeInventory,
  type OverviewItem,
} from '../inventory-overview';

const item = (overrides: Partial<OverviewItem> = {}): OverviewItem => ({
  productId: 'p1',
  status: 'active',
  counted: true,
  stock: 10,
  beyondStock: 0,
  reorderPoint: null,
  lastSaleDate: '2026-12-10',
  stockValue: 1000,
  ...overrides,
});

const CUTOFF = '2026-11-14';

describe('summarizeInventory', () => {
  it('should count products, items and total quantity over active items', () => {
    const result = summarizeInventory(
      [
        item({ productId: 'p1', stock: 4 }),
        item({ productId: 'p1', stock: 6 }),
        item({ productId: 'p2', stock: 5 }),
        item({ productId: 'p3', status: 'inactive', stock: 99 }),
      ],
      CUTOFF,
      true,
    );

    expect(result).toMatchObject({ products: 2, items: 3, quantity: 15 });
  });

  it('should count an item sold beyond stock as 0 and list it separately', () => {
    const result = summarizeInventory(
      [item({ stock: 0, beyondStock: 3, stockValue: 500 })],
      CUTOFF,
      true,
    );

    expect(result).toMatchObject({
      quantity: 0,
      beyondStockItems: 1,
      outOfStock: 1,
      stockValue: 0,
    });
  });

  it('should count out-of-stock counted items and leave out never-counted ones', () => {
    const result = summarizeInventory(
      [item({ stock: 0 }), item({ counted: false, stock: 0 })],
      CUTOFF,
      true,
    );

    expect(result).toMatchObject({ outOfStock: 1, notCounted: 1 });
  });

  it('should count low stock as in stock at or below the reorder point', () => {
    const result = summarizeInventory(
      [
        item({ stock: 5, reorderPoint: 5 }),
        item({ stock: 6, reorderPoint: 5 }),
        item({ stock: 3, reorderPoint: null }),
        item({ stock: 0, reorderPoint: 5 }),
      ],
      CUTOFF,
      true,
    );

    expect(result.lowStock).toBe(1);
  });

  it('should count slow-moving items: in stock with no sale before the cutoff, or never sold', () => {
    const result = summarizeInventory(
      [
        item({ lastSaleDate: '2026-10-01' }),
        item({ lastSaleDate: null }),
        item({ lastSaleDate: '2026-11-14' }),
        item({ lastSaleDate: '2026-10-01', stock: 0 }),
      ],
      CUTOFF,
      true,
    );

    expect(result.slowMoving).toBe(2);
  });

  it('should report stock value only when the caller may see it', () => {
    const items = [item({ stockValue: 1000 }), item({ stockValue: 250 })];

    expect(summarizeInventory(items, CUTOFF, true).stockValue).toBe(1250);
    expect(summarizeInventory(items, CUTOFF, false).stockValue).toBeNull();
  });
});

describe('report predicates', () => {
  it('should flag an item at or below its reorder point, but not one at zero stock', () => {
    expect(isLowStock(item({ stock: 4, reorderPoint: 4 }))).toBe(true);
    expect(isLowStock(item({ stock: 0, reorderPoint: 4 }))).toBe(false);
    expect(isLowStock(item({ stock: 5, reorderPoint: 4 }))).toBe(false);
  });

  it('should not flag low stock for an item without a reorder point', () => {
    expect(isLowStock(item({ stock: 1, reorderPoint: null }))).toBe(false);
  });

  it('should flag a counted item with zero shown stock as out of stock', () => {
    expect(isOutOfStock(item({ stock: 0 }))).toBe(true);
    expect(isOutOfStock(item({ stock: 0, counted: false }))).toBe(false);
  });

  it('should flag an item in stock with no sale before the window start as slow-moving', () => {
    expect(
      isSlowMoving(
        item({ stock: 2, lastSaleDate: '2026-10-01' }),
        '2026-11-14',
      ),
    ).toBe(true);
    expect(
      isSlowMoving(item({ stock: 2, lastSaleDate: null }), '2026-11-14'),
    ).toBe(true);
    expect(
      isSlowMoving(
        item({ stock: 2, lastSaleDate: '2026-12-01' }),
        '2026-11-14',
      ),
    ).toBe(false);
    expect(
      isSlowMoving(item({ stock: 0, lastSaleDate: null }), '2026-11-14'),
    ).toBe(false);
  });
});
