import { describe, expect, it } from 'vitest';
import type { AbcItemInput, AbcThresholds } from '@/types';
import { classifyAbc, suggestAbcAction } from '../abc';

// Hand-worked examples (T-141, spec m4-sales Q-SAL-7). Defaults: A up to 80% of revenue, B the
// next 15% (up to 95%), C the last 5%. An item that starts inside a group goes to that group;
// an item that starts exactly on a boundary goes to the next group.

const THRESHOLDS: AbcThresholds = { aShare: 0.8, bShare: 0.15 };

const item = (overrides: Partial<AbcItemInput> = {}): AbcItemInput => ({
  itemId: 'item-x',
  itemName: 'X',
  revenue: 100,
  stock: 5,
  ...overrides,
});

describe('suggestAbcAction', () => {
  it('should suggest push for group A', () => {
    expect(suggestAbcAction('A', 10)).toBe('push');
  });

  it('should suggest discount or promote for group B', () => {
    expect(suggestAbcAction('B', 10)).toBe('discount_or_promote');
  });

  it('should suggest clear out for group C with stock left', () => {
    expect(suggestAbcAction('C', 3)).toBe('clear_out');
  });

  it('should suggest stop for group C with no stock', () => {
    expect(suggestAbcAction('C', 0)).toBe('stop');
  });
});

describe('classifyAbc', () => {
  it('should put a single item in group A', () => {
    const { rows } = classifyAbc([item({ revenue: 500 })], THRESHOLDS);
    expect(rows.map(row => row.group)).toEqual(['A']);
  });

  it('should split 80, 15 and 5 percent into A, B and C at the boundaries', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 80 }),
      item({ itemId: 'b', itemName: 'B', revenue: 15 }),
      item({ itemId: 'c', itemName: 'C', revenue: 5 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => [row.itemId, row.group])).toEqual([
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
    ]);
  });

  it('should put an item that starts before 80% into A even if it crosses 80%', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 70 }),
      item({ itemId: 'b', itemName: 'B', revenue: 30 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => row.group)).toEqual(['A', 'A']);
  });

  it('should put an item that starts exactly at 80% into B', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 80 }),
      item({ itemId: 'b', itemName: 'B', revenue: 20 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => row.group)).toEqual(['A', 'B']);
  });

  it('should put an item that starts exactly at 95% into C', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 80 }),
      item({ itemId: 'b', itemName: 'B', revenue: 15 }),
      item({ itemId: 'c', itemName: 'C', revenue: 5 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows[2].group).toBe('C');
  });

  it('should sort by revenue descending and give the cumulative share', () => {
    const items = [
      item({ itemId: 'low', itemName: 'Low', revenue: 10 }),
      item({ itemId: 'high', itemName: 'High', revenue: 90 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => row.itemId)).toEqual(['high', 'low']);
    expect(rows.map(row => row.cumulativeShare)).toEqual([0.9, 1]);
  });

  it('should use the thresholds it is given', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 50 }),
      item({ itemId: 'b', itemName: 'B', revenue: 50 }),
    ];
    const { rows } = classifyAbc(items, { aShare: 0.5, bShare: 0.4 });
    expect(rows.map(row => row.group)).toEqual(['A', 'B']);
  });

  it('should set the action from the group and stock', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 80, stock: 0 }),
      item({ itemId: 'b', itemName: 'B', revenue: 15, stock: 2 }),
      item({ itemId: 'c', itemName: 'C', revenue: 5, stock: 0 }),
    ];
    const { rows } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => row.action)).toEqual([
      'push',
      'discount_or_promote',
      'stop',
    ]);
  });

  it('should list zero and negative revenue items apart from A, B and C', () => {
    const items = [
      item({ itemId: 'a', itemName: 'A', revenue: 100 }),
      item({ itemId: 'zero', itemName: 'Zero', revenue: 0 }),
      item({ itemId: 'neg', itemName: 'Neg', revenue: -20 }),
    ];
    const { rows, excluded } = classifyAbc(items, THRESHOLDS);
    expect(rows.map(row => row.itemId)).toEqual(['a']);
    expect(excluded.map(row => row.itemId).sort()).toEqual(['neg', 'zero']);
  });

  it('should return no rows for an empty list', () => {
    expect(classifyAbc([], THRESHOLDS)).toEqual({ rows: [], excluded: [] });
  });
});
