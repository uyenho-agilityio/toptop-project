// Order statuses as the platforms report them (spec m1-metrics-engine.md, Q-ENG-4).
// `to_ship` and `shipping` are in progress; `cancelled` and `returned` are not valid orders.
export const ORDER_STATUSES = [
  'to_ship',
  'shipping',
  'completed',
  'cancelled',
  'returned',
] as const;

// Below these sizes a change counts as flat, as in the Prototype `delta()` (Q-ENG-8).
export const CHANGE_THRESHOLDS = {
  /** A ratio: 0.0005 is 0.05%. */
  percent: 0.0005,
  /** Whole VND. */
  amount: 1,
  /** Percentage points. */
  points: 0.05,
} as const;
