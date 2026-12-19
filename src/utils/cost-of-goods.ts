/** A quantity leaving one lot, with that lot's unit cost (null when the lot has no cost). */
export type LotPiece = { quantity: number; unitCost: number | null };

/**
 * Value of units leaving stock, each at its own lot cost (spec m4-profit-engine, Q-PRF-4).
 * Returns null when any piece has no lot cost, so a profit is never built on a guessed 0.
 */
export const lotOutflowValue = (pieces: LotPiece[]): number | null => {
  let total = 0;

  for (const piece of pieces) {
    if (piece.unitCost === null) {
      return null;
    }
    total += piece.quantity * piece.unitCost;
  }

  return Math.round(total);
};

/**
 * Value of units with no lot stock, or of a count difference, at the latest receipt lot cost
 * (spec m3-suppliers, P-VAL-2 and P-VAL-4). Null when that lot has no cost.
 */
export const shortfallValue = (
  quantity: number,
  latestLotCost: number | null,
): number | null => {
  if (latestLotCost === null) {
    return null;
  }

  return Math.round(quantity * latestLotCost);
};
