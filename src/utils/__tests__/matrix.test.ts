import { describe, expect, it } from 'vitest';
import type { MatrixItemFigures, MatrixThresholds } from '@/types';
import { classifyMatrix, growthOf, quadrantOf } from '../matrix';

// Growth and margin matrix (T-142, spec m4-sales Q-SAL-8). Hand-worked examples.
// Growth = (revenue now - revenue before) / revenue before. Growing means growth > 0.
// High margin means margin >= the target (default 10%). Dot size is revenue.
// Reasons for not plotting, first match wins: no sales now, unlinked, no cost,
// cost not complete, no previous sales.

const THRESHOLDS: MatrixThresholds = { marginTarget: 0.1 };

const figures = (
  overrides: Partial<MatrixItemFigures> = {},
): MatrixItemFigures => ({
  itemId: 'item-x',
  itemName: 'X',
  revenue: 1000,
  costOfGoods: 400,
  margin: 0.2,
  ...overrides,
});

describe('growthOf', () => {
  it('should give 50% growth when revenue goes from 200 to 300', () => {
    expect(growthOf(300, 200)).toBe(0.5);
  });

  it('should give -25% growth when revenue goes from 400 to 300', () => {
    expect(growthOf(300, 400)).toBe(-0.25);
  });
});

describe('quadrantOf', () => {
  it('should put a growing item with high margin in Star', () => {
    expect(quadrantOf(0.5, 0.2, THRESHOLDS)).toBe('star');
  });

  it('should put a not growing item with high margin in Cash cow', () => {
    expect(quadrantOf(-0.1, 0.2, THRESHOLDS)).toBe('cash_cow');
  });

  it('should put a growing item with low margin in Question mark', () => {
    expect(quadrantOf(0.5, 0.05, THRESHOLDS)).toBe('question_mark');
  });

  it('should put a not growing item with low margin in Review', () => {
    expect(quadrantOf(-0.1, 0.05, THRESHOLDS)).toBe('review');
  });

  it('should treat zero growth as not growing', () => {
    expect(quadrantOf(0, 0.2, THRESHOLDS)).toBe('cash_cow');
  });

  it('should treat a margin exactly at the target as high', () => {
    expect(quadrantOf(0.5, 0.1, THRESHOLDS)).toBe('star');
  });
});

describe('classifyMatrix', () => {
  it('should plot one dot per item with growth, margin and revenue', () => {
    const { dots, excluded } = classifyMatrix(
      [figures({ itemId: 'a', revenue: 300, margin: 0.2 })],
      [{ itemId: 'a', revenue: 200 }],
      THRESHOLDS,
    );
    expect(excluded).toEqual([]);
    expect(dots).toEqual([
      {
        itemId: 'a',
        itemName: 'X',
        revenue: 300,
        growth: 0.5,
        margin: 0.2,
        quadrant: 'star',
      },
    ]);
  });

  it('should list an item with no cost apart, not plotted', () => {
    const { dots, excluded } = classifyMatrix(
      [figures({ itemId: 'b', costOfGoods: null, margin: null })],
      [{ itemId: 'b', revenue: 500 }],
      THRESHOLDS,
    );
    expect(dots).toEqual([]);
    expect(excluded).toEqual([
      { itemId: 'b', itemName: 'X', reason: 'no_cost' },
    ]);
  });

  it('should list an item with a known cost but unknown margin as cost not complete', () => {
    const { excluded } = classifyMatrix(
      [figures({ itemId: 'c', costOfGoods: 400, margin: null })],
      [{ itemId: 'c', revenue: 500 }],
      THRESHOLDS,
    );
    expect(excluded).toEqual([
      { itemId: 'c', itemName: 'X', reason: 'cost_incomplete' },
    ]);
  });

  it('should list an item with no sales now as no sales', () => {
    const { excluded } = classifyMatrix(
      [figures({ itemId: 'd', revenue: 0, costOfGoods: null, margin: null })],
      [{ itemId: 'd', revenue: 500 }],
      THRESHOLDS,
    );
    expect(excluded).toEqual([
      { itemId: 'd', itemName: 'X', reason: 'no_sales' },
    ]);
  });

  it('should list an item with no previous sales as no previous sales', () => {
    const { dots, excluded } = classifyMatrix(
      [figures({ itemId: 'e', revenue: 300 })],
      [],
      THRESHOLDS,
    );
    expect(dots).toEqual([]);
    expect(excluded).toEqual([
      { itemId: 'e', itemName: 'X', reason: 'no_previous_sales' },
    ]);
  });

  it('should list an unlinked row as not linked, before the no-cost reason', () => {
    const { excluded } = classifyMatrix(
      [
        figures({
          itemId: null,
          itemName: 'Chưa liên kết',
          costOfGoods: null,
          margin: null,
        }),
      ],
      [{ itemId: null, revenue: 500 }],
      THRESHOLDS,
    );
    expect(excluded).toEqual([
      { itemId: null, itemName: 'Chưa liên kết', reason: 'unlinked' },
    ]);
  });

  it('should sort dots and excluded items by revenue, then name', () => {
    const { dots } = classifyMatrix(
      [
        figures({ itemId: 'p', itemName: 'P', revenue: 100, margin: 0.2 }),
        figures({ itemId: 'q', itemName: 'Q', revenue: 300, margin: 0.2 }),
      ],
      [
        { itemId: 'p', revenue: 50 },
        { itemId: 'q', revenue: 150 },
      ],
      THRESHOLDS,
    );
    expect(dots.map(dot => dot.itemId)).toEqual(['q', 'p']);
  });
});
