import type { TopProductRow, TopProductsMetric } from '@/types';

// Ranks the top-selling rows by net revenue or by quantity (T-51, design-t51.md round 5).
// Ties go to SKU A to Z, then shop name, so the order is the same on every read. A row with no quantity sold is left out. The input is not changed.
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
      const bySku = a.sku.localeCompare(b.sku);
      return bySku !== 0 ? bySku : a.shopName.localeCompare(b.shopName);
    })
    .slice(0, limit);
