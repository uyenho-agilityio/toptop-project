import type {
  AbcAction,
  AbcClassification,
  AbcGroup,
  AbcItemInput,
  AbcRow,
  AbcThresholds,
} from '@/types';

// ABC classification (T-141, spec Q-SAL-7). Items are sorted by net revenue, descending, and
// accumulated. An item goes to the group its starting share falls in, so an item that crosses a
// boundary goes to the higher group. Shares are compared as integers (basis points times revenue)
// so a boundary is never missed by a float error.

const BASIS_POINTS = 10000;

// The suggested action for a group. C is cleared out while stock is left, and stopped when none is.
export const suggestAbcAction = (group: AbcGroup, stock: number): AbcAction => {
  if (group === 'A') return 'push';
  if (group === 'B') return 'discount_or_promote';
  return stock > 0 ? 'clear_out' : 'stop';
};

const byRevenueThenName = (a: AbcItemInput, b: AbcItemInput) => {
  if (a.revenue !== b.revenue) return b.revenue - a.revenue;
  const byName = a.itemName.localeCompare(b.itemName);
  return byName !== 0 ? byName : a.itemId.localeCompare(b.itemId);
};

// The rows in A, B and C, and the items with zero or negative revenue, listed apart.
export const classifyAbc = (
  items: readonly AbcItemInput[],
  thresholds: AbcThresholds,
): AbcClassification => {
  const aBasisPoints = Math.round(thresholds.aShare * BASIS_POINTS);
  const abBasisPoints = Math.round(
    (thresholds.aShare + thresholds.bShare) * BASIS_POINTS,
  );
  const ranked = items.filter(item => item.revenue > 0).sort(byRevenueThenName);
  const excluded = items
    .filter(item => item.revenue <= 0)
    .sort(byRevenueThenName);
  const total = ranked.reduce((sum, item) => sum + item.revenue, 0);

  let before = 0;
  const rows: AbcRow[] = ranked.map(item => {
    const startBasisPoints = before * BASIS_POINTS;
    const group: AbcGroup =
      startBasisPoints < aBasisPoints * total
        ? 'A'
        : startBasisPoints < abBasisPoints * total
          ? 'B'
          : 'C';
    before += item.revenue;
    return {
      ...item,
      group,
      action: suggestAbcAction(group, item.stock),
      cumulativeShare: before / total,
    };
  });
  return { rows, excluded };
};
