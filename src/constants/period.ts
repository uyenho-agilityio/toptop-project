// The quick periods of the shared filter (spec m1-period-filter, T-21).
export const PERIODS = ['daily', 'weekly', 'monthly'] as const;

// The period used when the URL has none or an invalid one (Q-PER-3).
export const DEFAULT_PERIOD = 'weekly';

// The URL query parameter that holds the period (Q-PER-4).
export const PERIOD_PARAM = 'period';

// Modules whose header shows the period filter (Q-PER-2).
export const PERIOD_FILTER_MODULES = [
  'overview',
  'sales',
  'marketing',
  'finance',
  'supplier',
] as const;
