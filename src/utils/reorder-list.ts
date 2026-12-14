// The Products-to-reorder list (T-71, spec m3-inventory "Items to reorder", Q-ROP-2).
// One module decides who is listed, the suggested quantity and the reminder, so the list
// and its tests read the same rule.

export type ReorderReminder = 'orderNow' | 'orderToday' | 'leadTimeMissing';

export type ReorderListInput = {
  /** Stock on hand, never below 0 (the screen figure). */
  stock: number;
  /** The Admin's manual level, which replaces the calculated point (Q-ROP-2). */
  manualReorderLevel: number | null;
  /** The T-69 calculated point; null when an input is missing. */
  calculatedPoint: number | null;
  /** The item's lead time, or the main supplier's; null when neither is set. */
  leadTimeDays: number | null;
  /** Quantity on waiting purchase records (not subtracted in the listing). */
  onOrder: number;
};

export type ReorderListState = {
  isListed: boolean;
  isOutOfStock: boolean;
  reorderPoint: number | null;
  suggestedQuantity: number | null;
  reminder: ReorderReminder | null;
};

// Out of stock is always listed. Otherwise an item is listed when stock is at or below
// its reorder point. The suggestion fills the gap to the point, at least 1 unit.
export const reorderListState = (input: ReorderListInput): ReorderListState => {
  const isOutOfStock = input.stock <= 0;
  const reorderPoint = input.manualReorderLevel ?? input.calculatedPoint;
  const isAtPoint = reorderPoint !== null && input.stock <= reorderPoint;
  const isListed = isOutOfStock || isAtPoint;

  const suggestedQuantity =
    reorderPoint === null
      ? null
      : Math.max(reorderPoint - input.stock - input.onOrder, 1);

  const reminder: ReorderReminder | null = !isListed
    ? null
    : input.leadTimeDays === null
      ? 'leadTimeMissing'
      : isOutOfStock
        ? 'orderNow'
        : 'orderToday';

  return {
    isListed,
    isOutOfStock,
    reorderPoint,
    suggestedQuantity: isListed ? suggestedQuantity : null,
    reminder,
  };
};

export type ReorderSortRow = {
  name: string;
  stock: number;
  reorderPoint: number | null;
  isOutOfStock: boolean;
};

// Out of stock first; then the largest gap below the point (lowest stock left) first;
// then the name.
export const compareForReorder = (
  left: ReorderSortRow,
  right: ReorderSortRow,
): number => {
  if (left.isOutOfStock !== right.isOutOfStock)
    return left.isOutOfStock ? -1 : 1;
  const gap = (row: ReorderSortRow) => (row.reorderPoint ?? 0) - row.stock;
  if (gap(left) !== gap(right)) return gap(right) - gap(left);
  return left.name.localeCompare(right.name);
};
