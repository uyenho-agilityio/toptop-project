// The default slow-selling rules (T-52, spec m4-profit-engine Q-THR-1). A Business with no row in
// the threshold table reads these. The Admin changes them in M5 (setthr).
export const SLOW_MIN_ORDERS_DEFAULT = 3;
export const SLOW_DROP_RATE_DEFAULT = 0.3;
export const SLOW_COVER_DAYS_DEFAULT = 90;
