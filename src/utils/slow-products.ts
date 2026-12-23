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

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// The earliest day that can be chosen: a year typed partly (for example 0006) is not a real day.
export const FIRST_SLOW_AS_OF = '2000-01-01';

// The day the slow-selling windows end on (T-52, plan change of 2026-12-23). A missing value, a
// value that is not a real yyyy-mm-dd day, or a day after today falls back to today.
export const resolveSlowAsOf = (
  value: string | null | undefined,
  today: string,
): string => {
  if (!value || !DAY_PATTERN.test(value)) return today;
  const isRealDay =
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!isRealDay || value < FIRST_SLOW_AS_OF || value > today) return today;
  return value;
};
