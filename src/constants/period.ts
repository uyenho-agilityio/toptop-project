// The quick periods of the shared filter (spec m1-period-filter, T-21).
export const PERIODS = ['daily', 'weekly', 'monthly'] as const;

// The period used when the URL has none or an invalid one (Q-PER-3).
export const DEFAULT_PERIOD = 'weekly';

// The URL query parameter that holds the period (Q-PER-4).
export const PERIOD_PARAM = 'period';

// The period value that means the custom range picked in the calendar (T-22).
export const CUSTOM_PERIOD = 'custom';

// The URL query parameters that hold the custom start and end days (T-22).
export const FROM_PARAM = 'from';
export const TO_PARAM = 'to';

// The URL params that narrow the order list to one card, such as the system cancelled
// card (T-48). A change of period clears them, so the list is not left on an old card.
export const CARD_FILTER_PARAMS = ['status', 'cancelledBy'] as const;

// The URL param of the current page of a list. A change of period goes back to the first page,
// because the new period may have fewer pages.
export const PAGE_PARAM = 'page';

// Modules whose header shows the period filter (Q-PER-2).
export const PERIOD_FILTER_MODULES = [
  'overview',
  'sales',
  'marketing',
  'finance',
  'supplier',
] as const;
