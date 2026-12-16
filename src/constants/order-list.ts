// The order list (T-54, spec m4-sales.md, Q-SAL-10): the page sizes the table offers,
// the sortable columns and their defaults. The page and the sort live in the URL.
export const ORDER_LIST_PAGE_SIZES = [20, 50, 100] as const;
export type OrderListPageSize = (typeof ORDER_LIST_PAGE_SIZES)[number];
export const ORDER_LIST_PAGE_SIZE_DEFAULT: OrderListPageSize = 20;

export const ORDER_LIST_SORT_KEYS = ['date', 'quantity', 'value'] as const;
export type OrderListSortKey = (typeof ORDER_LIST_SORT_KEYS)[number];
export const ORDER_LIST_SORT_DEFAULT: OrderListSortKey = 'date';

export const ORDER_LIST_DIRECTIONS = ['asc', 'desc'] as const;
export type OrderListDirection = (typeof ORDER_LIST_DIRECTIONS)[number];
export const ORDER_LIST_DIRECTION_DEFAULT: OrderListDirection = 'desc';
