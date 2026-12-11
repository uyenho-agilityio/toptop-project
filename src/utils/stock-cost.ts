// Spec m3-suppliers, "Rounding of cost": a share of a value is round(value × count / total),
// half up. Computed in BigInt so large values stay exact.
export const priceUnits = (
  value: number,
  count: number,
  total: number,
): number => {
  const two = BigInt(2);
  const numerator = BigInt(value) * BigInt(count) * two + BigInt(total);
  return Number(numerator / (BigInt(total) * two));
};

// The cost of units leaving a stock of `onHand` units worth `value` (VND). When everything
// leaves, the whole remaining value leaves, so the stock value never drifts by a unit.
export const costOfLeaving = (
  value: number,
  onHand: number,
  leaving: number,
): number => (leaving >= onHand ? value : priceUnits(value, leaving, onHand));
