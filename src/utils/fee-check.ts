// The fee check (T-144, spec m4-finance Q-FEE-2). An order is flagged when its actual fees
// differ from the expected fees by more than the tolerance in percentage points of the order
// value AND by more than the tolerance in VND. Both tolerances come from the thresholds table.

export type FeeLine = { name: string; expected: number; actual: number };

export type FeeDifferenceInput = {
  orderValue: number;
  lines: readonly FeeLine[];
  tolerancePoints: number;
  toleranceVnd: number;
};

export type FeeDifferenceResult = {
  flagged: boolean;
  expected: number;
  actual: number;
  difference: number;
};

const sumOf = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

export const checkFeeDifference = ({
  orderValue,
  lines,
  tolerancePoints,
  toleranceVnd,
}: FeeDifferenceInput): FeeDifferenceResult => {
  const expected = sumOf(lines.map(line => line.expected));
  const actual = sumOf(lines.map(line => line.actual));
  const difference = actual - expected;
  const size = Math.abs(difference);
  return {
    flagged: size > toleranceVnd && size / orderValue > tolerancePoints,
    expected,
    actual,
    difference,
  };
};

export type ShippingFeeInput = {
  /** The seller shipping fee charged on the order, in VND. */
  charged: number;
  /** The configured shipping rate per order, in VND. */
  rate: number;
  toleranceVnd: number;
  /** The charged package weight from the settlement file, shown with the flag. */
  weightKg: number | null;
};

export type ShippingFeeResult = {
  flagged: boolean;
  excess: number;
  weightKg: number | null;
};

// The seller shipping fee above the configured rate is flagged only when the excess is over
// the VND tolerance (T-144 design Q4).
export const checkShippingFee = ({
  charged,
  rate,
  toleranceVnd,
  weightKg,
}: ShippingFeeInput): ShippingFeeResult => {
  const excess = charged - rate;
  return { flagged: excess > toleranceVnd, excess, weightKg };
};
