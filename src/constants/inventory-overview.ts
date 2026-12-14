// Slow-moving stock (T-74, spec m3-inventory Q-ANL-2): an item in stock with no sale for
// this many days. The Admin picks one of the windows on the Inventory overview.
export const SLOW_MOVING_WINDOW_DAYS = [30, 60, 90] as const;
export type SlowMovingWindowDays = (typeof SLOW_MOVING_WINDOW_DAYS)[number];
export const SLOW_MOVING_WINDOW_DEFAULT: SlowMovingWindowDays = 30;
