// Reference stock from a platform product file (T-156, spec m3-catalog, Q-MAP-5, Q4, Q8).
// Each warehouse is a `warehouse_quantity/<id>` cell in the listing's raw row. A blank or
// non-whole cell is "no figure", never 0. The figures are for comparison only.

export const WAREHOUSE_PREFIX = 'warehouse_quantity/';
const WHOLE_NUMBER = /^\d+$/;

export const warehouseTotalOf = (
  raw: Record<string, string> | null,
): number | null => {
  if (!raw) return null;
  let total: number | null = null;
  for (const [column, text] of Object.entries(raw)) {
    if (!column.startsWith(WAREHOUSE_PREFIX)) continue;
    const value = text.trim();
    if (!WHOLE_NUMBER.test(value)) continue;
    total = (total ?? 0) + Number(value);
  }
  return total;
};

// The combos a linked combo can make: the lowest of floor(item stock ÷ quantity) over its
// lines. Any line without a counted stock makes the whole figure unknown (null).
export const comboStockOf = (
  lines: { quantity: number; stock: number | null }[],
): number | null => {
  if (lines.length === 0) return null;
  let lowest: number | null = null;
  for (const line of lines) {
    if (line.stock === null) return null;
    const combos = Math.floor(line.stock / line.quantity);
    lowest = lowest === null ? combos : Math.min(lowest, combos);
  }
  return lowest;
};

// Reference minus the app's stock; null when either figure is missing.
export const differenceOf = (
  reference: number | null,
  app: number | null,
): number | null =>
  reference === null || app === null ? null : reference - app;
