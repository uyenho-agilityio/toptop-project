import type {
  SlowProductRow,
  SlowProductStats,
  SlowReason,
  SlowThresholds,
} from '@/types';

// Slow-selling base items (T-52, plan R1). An item is slow when one rule holds; each rule that
// holds is a reason. Cover uses integers (stock × 30 against days × units) to avoid float errors.
const DAYS_IN_WINDOW = 30;

export const classifySlowProduct = (
  stats: SlowProductStats,
  thresholds: SlowThresholds,
): SlowReason[] => {
  const reasons: SlowReason[] = [];
  if (stats.ordersNow < thresholds.minOrders) reasons.push('few_orders');
  if (
    stats.revenuePrior > 0 &&
    stats.revenueNow <= stats.revenuePrior * (1 - thresholds.dropRate)
  ) {
    reasons.push('down');
  }
  // Stock held with nothing sold in the window counts as over the limit.
  const isOverCover =
    stats.unitsNow === 0 ||
    stats.stock * DAYS_IN_WINDOW > thresholds.coverDays * stats.unitsNow;
  if (stats.stock > 0 && isOverCover) reasons.push('long_stock');
  return reasons;
};

const daysOfCoverOf = (stats: SlowProductStats): number | null =>
  stats.unitsNow === 0 ? null : (stats.stock * DAYS_IN_WINDOW) / stats.unitsNow;

// The slow-selling rows: most reasons first, then the lowest current revenue, then name A to Z.
// The input is not changed.
export const rankSlowProducts = (
  stats: readonly SlowProductStats[],
  thresholds: SlowThresholds,
): SlowProductRow[] =>
  stats
    .map(item => ({
      ...item,
      reasons: classifySlowProduct(item, thresholds),
      daysOfCover: daysOfCoverOf(item),
    }))
    .filter(row => row.reasons.length > 0)
    .sort((a, b) => {
      if (a.reasons.length !== b.reasons.length) {
        return b.reasons.length - a.reasons.length;
      }
      if (a.revenueNow !== b.revenueNow) return a.revenueNow - b.revenueNow;
      return a.itemName.localeCompare(b.itemName);
    });
