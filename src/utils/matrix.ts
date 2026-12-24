import type {
  MatrixClassification,
  MatrixDot,
  MatrixExcluded,
  MatrixExclusionReason,
  MatrixItemFigures,
  MatrixPreviousRevenue,
  MatrixQuadrant,
  MatrixThresholds,
} from '@/types';

// The growth and margin matrix (T-142, spec m4-sales Q-SAL-8). Growth is against the previous
// period; growing means growth > 0. High margin means margin >= the target. An item that cannot be
// plotted is listed apart with one reason; the first matching reason wins.

// Growth of revenue against the previous period.
export const growthOf = (revenue: number, previousRevenue: number) =>
  (revenue - previousRevenue) / previousRevenue;

// The quadrant of one dot: growing or not (0% is not growing), high or low margin.
export const quadrantOf = (
  growth: number,
  margin: number,
  thresholds: MatrixThresholds,
): MatrixQuadrant => {
  const isGrowing = growth > 0;
  const isHighMargin = margin >= thresholds.marginTarget;
  if (isGrowing) return isHighMargin ? 'star' : 'question_mark';
  return isHighMargin ? 'cash_cow' : 'review';
};

const byRevenueThenName = (a: MatrixDot, b: MatrixDot) =>
  b.revenue !== a.revenue
    ? b.revenue - a.revenue
    : a.itemName.localeCompare(b.itemName);

const byName = (a: MatrixExcluded, b: MatrixExcluded) =>
  a.itemName.localeCompare(b.itemName);

// The reason an item cannot be plotted, or null when it can. The order is the priority.
const exclusionOf = (
  item: MatrixItemFigures,
  hasPrevious: boolean,
): MatrixExclusionReason | null => {
  if (item.revenue <= 0) return 'no_sales';
  if (item.itemId === null) return 'unlinked';
  if (item.costOfGoods === null) return 'no_cost';
  if (item.margin === null) return 'cost_incomplete';
  if (!hasPrevious) return 'no_previous_sales';
  return null;
};

export const classifyMatrix = (
  items: readonly MatrixItemFigures[],
  previous: readonly MatrixPreviousRevenue[],
  thresholds: MatrixThresholds,
): MatrixClassification => {
  const previousById = new Map(previous.map(row => [row.itemId, row.revenue]));
  const dots: MatrixDot[] = [];
  const excluded: MatrixExcluded[] = [];

  for (const item of items) {
    const previousRevenue = previousById.get(item.itemId) ?? 0;
    const reason = exclusionOf(item, previousRevenue > 0);
    if (reason !== null) {
      excluded.push({ itemId: item.itemId, itemName: item.itemName, reason });
      continue;
    }
    const growth = growthOf(item.revenue, previousRevenue);
    const margin = item.margin as number;
    dots.push({
      itemId: item.itemId,
      itemName: item.itemName,
      revenue: item.revenue,
      growth,
      margin,
      quadrant: quadrantOf(growth, margin, thresholds),
    });
  }

  dots.sort(byRevenueThenName);
  excluded.sort(byName);
  return { dots, excluded };
};
