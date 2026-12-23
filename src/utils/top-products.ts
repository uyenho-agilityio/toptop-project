import type { TopProductRow, TopProductsMetric } from '@/types';

// Ranks the top-selling base items by net revenue or by quantity (T-51, design-t51.md round 7).
// Ties go to item name A to Z. A row with no quantity sold is left out. The input is not changed.
export const rankTopProducts = (
  rows: readonly TopProductRow[],
  metric: TopProductsMetric,
  limit: number,
): TopProductRow[] =>
  rows
    .filter(row => row.quantity > 0)
    .sort((a, b) => {
      const byMetric = b[metric] - a[metric];
      if (byMetric !== 0) return byMetric;
      return a.itemName.localeCompare(b.itemName);
    })
    .slice(0, limit);
