import { RETURN_COST_FIELDS } from '@/constants';
import { parseVnd } from './vnd';

// The return cost of one order from its settled rows: the settlement total of each row, summed
// (spec m4-profit-engine.md, Q-PRF-5). A negative cost is what the Business bears. No settled
// row gives null: the cost is unknown, never 0.
export const returnCostOf = (
  rows: readonly Record<string, string>[],
): number | null => {
  if (rows.length === 0) return null;
  return rows.reduce(
    (sum, row) =>
      sum +
      RETURN_COST_FIELDS.reduce(
        (rowSum, field) => rowSum + (parseVnd(row[field] ?? '') ?? 0),
        0,
      ),
    0,
  );
};
