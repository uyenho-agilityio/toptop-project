import type { OrderOutcome } from '@/constants';
import { ORDER_OUTCOMES } from '@/constants';
import type {
  ProblemProductRow,
  ProblemProductStats,
  ProblemReason,
  ProblemThresholds,
} from '@/types';

// Products with problems (T-53, design-t53.md). A rule that holds is a reason. Rates and shares
// are compared as whole basis points so that no float error decides a boundary.
const DAYS_IN_WINDOW = 30;
const BASIS_POINTS = 10_000;

const toBasisPoints = (share: number) => Math.round(share * BASIS_POINTS);

export const mainOutcomeOf = (
  counts: Partial<Record<OrderOutcome, number>>,
): OrderOutcome | null => {
  let main: OrderOutcome | null = null;
  let mainCount = 0;
  for (const outcome of ORDER_OUTCOMES) {
    if (outcome === 'valid') continue;
    const count = counts[outcome] ?? 0;
    if (count > mainCount) {
      main = outcome;
      mainCount = count;
    }
  }
  return main;
};

export const classifyProblemProduct = (
  stats: ProblemProductStats,
  thresholds: ProblemThresholds,
): ProblemReason[] => {
  const reasons: ProblemReason[] = [];
  const returnBasisPoints = toBasisPoints(thresholds.returnRate);
  if (
    stats.placedNow >= thresholds.minOrders &&
    stats.placedNow > 0 &&
    stats.endedNow * BASIS_POINTS >= returnBasisPoints * stats.placedNow
  ) {
    reasons.push('high_cancel_return');
  }

  const keptBasisPoints = BASIS_POINTS - toBasisPoints(thresholds.dropRate);
  if (
    stats.revenuePrior > 0 &&
    stats.revenueNow * BASIS_POINTS <= stats.revenuePrior * keptBasisPoints
  ) {
    reasons.push('sharp_drop');
  }

  if (stats.stock <= 0) {
    if (stats.unitsNow > 0) reasons.push('out_of_stock');
  } else if (
    stats.unitsNow > 0 &&
    stats.stock * DAYS_IN_WINDOW <= thresholds.coverDays * stats.unitsNow
  ) {
    reasons.push('nearly_out');
  }
  return reasons;
};

const daysOfCoverOf = (stats: ProblemProductStats): number | null =>
  stats.unitsNow === 0
    ? null
    : (Math.max(stats.stock, 0) * DAYS_IN_WINDOW) / stats.unitsNow;

// The problem rows: most reasons first, then the lowest current revenue, then name A to Z.
// The input is not changed.
export const rankProblemProducts = (
  stats: readonly ProblemProductStats[],
  thresholds: ProblemThresholds,
): ProblemProductRow[] =>
  stats
    .map(item => ({
      ...item,
      reasons: classifyProblemProduct(item, thresholds),
      mainOutcome: mainOutcomeOf(item.outcomeCounts),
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
