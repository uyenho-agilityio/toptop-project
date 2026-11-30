import type { MetricChangeRules } from '@/types';

// How each metric's change versus the previous period is shown (spec m1-metrics-engine.md).
// The type keeps profit an amount: a percentage of a loss misleads (T-29).
export const METRIC_CHANGE_RULES: MetricChangeRules = {
  orderCount: { kind: 'percent', isInverse: false },
  netRevenue: { kind: 'percent', isInverse: false },
  cost: { kind: 'percent', isInverse: true },
  profit: { kind: 'amount', isInverse: false },
};
