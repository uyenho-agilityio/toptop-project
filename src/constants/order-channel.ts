// The channel of an order, from the file's Order Channel (T-55). "Product cards" and
// "LIVE" are the known values; any other value shows as not known.
export const ORDER_CHANNELS = ['product_cards', 'live'] as const;

export type OrderChannel = (typeof ORDER_CHANNELS)[number];
