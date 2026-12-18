// How a sold unit is costed (spec m4-profit-engine, Q-PRF-4). Lot cost is the first option;
// more options are added here when another industry needs them.
export const COST_METHODS = ['lot_cost'] as const;

export type CostMethod = (typeof COST_METHODS)[number];

export const DEFAULT_COST_METHOD: CostMethod = 'lot_cost';
