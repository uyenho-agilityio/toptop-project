// Reorder point (T-69, spec m3-inventory Q-ROP-1). The Admin picks the number of recent
// days the average is taken over; the list and the default are fixed here.
export const REORDER_WINDOW_DAYS = [7, 14, 30, 60, 90] as const;
export type ReorderWindowDays = (typeof REORDER_WINDOW_DAYS)[number];
export const REORDER_WINDOW_DEFAULT: ReorderWindowDays = 30;
