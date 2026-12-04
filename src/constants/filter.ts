// The URL query parameters of the platform and shop filter (spec m2-shops-connections, Q-FLT-2).
export const PLATFORM_PARAM = 'platform';
export const SHOP_PARAM = 'shop';

// The value of a select that means "All" (no param in the URL, Q-FLT-1).
export const ALL_FILTER_VALUE = '';

// Modules whose header shows the platform and shop filter (Q-FLT-2). Supplier keeps the period only.
export const SHOP_FILTER_MODULES = [
  'overview',
  'sales',
  'marketing',
  'finance',
] as const;
