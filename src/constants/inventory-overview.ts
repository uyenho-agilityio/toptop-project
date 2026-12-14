// Slow-moving stock (T-74, spec m3-inventory Q-ANL-2): an item in stock with no sale for
// this many days. The Admin picks one of the windows on the Inventory overview.
export const SLOW_MOVING_WINDOW_DAYS = [30, 60, 90] as const;
export type SlowMovingWindowDays = (typeof SLOW_MOVING_WINDOW_DAYS)[number];
export const SLOW_MOVING_WINDOW_DEFAULT: SlowMovingWindowDays = 30;

// Rows per page of the Inventory item table (T-74 review). The Admin picks one of these; the
// default is 15, as on the reference table.
export const INVENTORY_PAGE_SIZES = [5, 10, 15, 20] as const;
export type InventoryPageSize = (typeof INVENTORY_PAGE_SIZES)[number];
export const INVENTORY_PAGE_SIZE_DEFAULT: InventoryPageSize = 15;
