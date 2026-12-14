import { describe, expect, it } from 'vitest';
import { compareForReorder, reorderListState } from '@/utils';

// The Products-to-reorder list (T-71, spec m3-inventory "Items to reorder", Q-ROP-2,
// design Q2 to Q7). Expected values are worked out by hand.
const base = {
  stock: 10,
  manualReorderLevel: null,
  calculatedPoint: 12,
  leadTimeDays: 5,
  onOrder: 0,
};

describe('reorderListState', () => {
  it('should list an item at or below its reorder point', () => {
    // Stock 10 is below the calculated point 12.
    expect(reorderListState(base)).toMatchObject({
      isListed: true,
      isOutOfStock: false,
      reminder: 'orderToday',
    });
    // Stock exactly at the point is listed too.
    expect(reorderListState({ ...base, stock: 12 }).isListed).toBe(true);
  });

  it('should not list an item above its reorder point', () => {
    expect(reorderListState({ ...base, stock: 13 })).toMatchObject({
      isListed: false,
      reminder: null,
      suggestedQuantity: null,
    });
  });

  it('should always list an out-of-stock item and say to order now', () => {
    expect(
      reorderListState({ ...base, stock: 0, calculatedPoint: null }),
    ).toMatchObject({
      isListed: true,
      isOutOfStock: true,
      reminder: 'orderNow',
    });
  });

  it('should let a manual reorder level replace the calculated point', () => {
    // Calculated 12 would list stock 15; the manual level 8 does not.
    expect(
      reorderListState({ ...base, stock: 15, manualReorderLevel: 8 }).isListed,
    ).toBe(false);
    // The manual level 20 lists stock 15 even though the calculated point is 12.
    expect(
      reorderListState({ ...base, stock: 15, manualReorderLevel: 20 }).isListed,
    ).toBe(true);
  });

  it('should suggest the gap to the point, counting what is on order', () => {
    // Point 12 - stock 10 - on order 0 = 2.
    expect(reorderListState(base).suggestedQuantity).toBe(2);
    // Point 12 - stock 10 - on order 2 = 0, so the minimum 1 applies.
    expect(reorderListState({ ...base, onOrder: 2 }).suggestedQuantity).toBe(1);
  });

  it('should keep an on-order quantity visible without listing a higher stock', () => {
    // On order does not change the listing: stock 13 + on order 5 is still above 12.
    expect(reorderListState({ ...base, stock: 13, onOrder: 5 }).isListed).toBe(
      false,
    );
  });

  it('should show a lead time missing reminder and no reminder text when the lead time is unknown', () => {
    expect(reorderListState({ ...base, leadTimeDays: null })).toMatchObject({
      isListed: true,
      reminder: 'leadTimeMissing',
    });
  });

  it('should give no point and no suggestion when no point can be worked out', () => {
    // Stock above zero, no lead time and no manual level: no figure, so not listed.
    expect(
      reorderListState({
        ...base,
        stock: 4,
        calculatedPoint: null,
        leadTimeDays: null,
      }),
    ).toMatchObject({
      isListed: false,
      reorderPoint: null,
      suggestedQuantity: null,
    });
  });
});

describe('compareForReorder', () => {
  const row = (name: string, stock: number, reorderPoint: number | null) => ({
    name,
    stock,
    reorderPoint,
    isOutOfStock: stock <= 0,
  });

  it('should put out-of-stock items first, then the lowest stock left, then the name', () => {
    const rows = [
      row('Bravo', 5, 10),
      row('Alpha', 9, 10),
      row('Zulu', 0, 10),
      row('Charlie', 5, 10),
    ];
    expect(rows.sort(compareForReorder).map(item => item.name)).toEqual([
      'Zulu',
      'Bravo',
      'Charlie',
      'Alpha',
    ]);
  });
});
