import { describe, expect, it } from 'vitest';
import { computeReorderPoint } from '@/utils';

// Reorder point = average units sold per day × lead time in days + safety stock,
// rounded up to whole units (Q-ROP-1). Expected values are worked out by hand.
describe('computeReorderPoint', () => {
  it('should add safety stock to units per day times lead time', () => {
    // 90 units over 30 days is 3 a day; 3 × 5 days = 15; + 4 safety stock = 19.
    expect(
      computeReorderPoint({
        unitsSold: 90,
        days: 30,
        leadTimeDays: 5,
        safetyStock: 4,
      }),
    ).toEqual({ value: 19, missing: [] });
  });

  it('should round the figure up to whole units', () => {
    // 10 units over 7 days is 1.4286 a day; × 5 days = 7.1429; rounded up = 8.
    expect(
      computeReorderPoint({
        unitsSold: 10,
        days: 7,
        leadTimeDays: 5,
        safetyStock: 0,
      }),
    ).toEqual({ value: 8, missing: [] });
  });

  it('should not round up a whole result', () => {
    // 60 units over 30 days is 2 a day; × 4 days = 8 exactly.
    expect(
      computeReorderPoint({
        unitsSold: 60,
        days: 30,
        leadTimeDays: 4,
        safetyStock: 0,
      }),
    ).toEqual({ value: 8, missing: [] });
  });

  it('should show the safety stock when no units were sold', () => {
    // No sales in the window is a valid average of 0, so a figure is still shown.
    expect(
      computeReorderPoint({
        unitsSold: 0,
        days: 30,
        leadTimeDays: 5,
        safetyStock: 2,
      }),
    ).toEqual({ value: 2, missing: [] });
  });

  it('should return no figure and name lead time when it is missing', () => {
    expect(
      computeReorderPoint({
        unitsSold: 90,
        days: 30,
        leadTimeDays: null,
        safetyStock: 0,
      }),
    ).toEqual({ value: null, missing: ['leadTime'] });
  });
});
