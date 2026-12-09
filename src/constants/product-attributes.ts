// Product attributes as configuration (T-66, spec m3-catalog "Configuration attributes",
// Q-CAT-3, Q-CAT-8, Q-TRK-1, Q-ROP-1). Nothing here is specific to one industry: the
// Admin names the variant dimensions and chooses the tracking mode from a list.

// The tracking modes (Q-TRK-1). `quantity` is the default; the others add lot and
// serial fields in later tickets (T-67, T-70).
export const TRACKING_MODES = ['quantity', 'lot', 'serial'] as const;
export type TrackingMode = (typeof TRACKING_MODES)[number];
export const DEFAULT_TRACKING_MODE: TrackingMode = 'quantity';

// Up to 3 variant dimensions (Q-CAT-3), each a name and a value.
export const MAX_OPTION_COUNT = 3;
export const OPTION_NAME_MAX_LENGTH = 20;
export const OPTION_VALUE_MAX_LENGTH = 40;

// A purchase unit's name and its conversion factor to the stock unit (Q-CAT-8).
export const PURCHASE_UNIT_NAME_MAX_LENGTH = 20;
export const PURCHASE_UNIT_FACTOR_MAX = 1_000_000;

// Lead time in days, safety stock and the manual reorder level, in whole numbers.
export const LEAD_TIME_DAYS_MAX = 365;
export const STOCK_QUANTITY_MAX = 1_000_000;

// The reason the server gives when a variant-name count cannot change (409).
export const OPTION_NAMES_IN_USE_REASON = 'option_names_in_use';
