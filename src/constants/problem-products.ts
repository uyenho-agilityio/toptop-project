// The default problem-product rules (T-53, spec m4-sales Q-SAL-9 and Q-THR-1, Build Plan setthr).
// A Business with no row in the threshold table reads these. The Admin changes them in M5 (setthr).
export const PROBLEM_MIN_ORDERS_DEFAULT = 10;
export const PROBLEM_DROP_RATE_DEFAULT = 0.3;
export const PROBLEM_RETURN_RATE_DEFAULT = 0.1;
export const PROBLEM_COVER_DAYS_DEFAULT = 7;
