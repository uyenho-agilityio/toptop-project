// Returns awaiting receipt (T-73, spec m3-inventory Q-STK-5, P-STK-2).
export const RETURN_STATES = [
  'awaiting',
  'sellable',
  'damaged',
  'not_received',
] as const;
export type ReturnState = (typeof RETURN_STATES)[number];

// The choices the Admin makes when the goods come back (Q-STK-5).
export const RETURN_CHOICES = ['sellable', 'damaged', 'not_received'] as const;
export type ReturnChoice = (typeof RETURN_CHOICES)[number];

// A return waiting more than this many days is highlighted (P-STK-2).
export const RETURN_WAIT_DAYS = 7;

// The reasons for a damaged return: a subset of the stock movement reasons, so the labels
// are shared. "Other" needs a note.
export const RETURN_DAMAGE_REASONS = [
  'damaged_in_transit',
  'expired',
  'other',
] as const;

// How each order status moves stock (T-73, spec m3-inventory Q-STK-5). Read by the stock
// rule only; the valid-order rule for metrics stays in the metrics engine.
export type OrderStockFlags = {
  cancelled: boolean;
  shipped: boolean;
  lost: boolean;
};
export const ORDER_STOCK_FLAGS: Record<string, OrderStockFlags> = {
  to_ship: { cancelled: false, shipped: false, lost: false },
  shipping: { cancelled: false, shipped: true, lost: false },
  completed: { cancelled: false, shipped: true, lost: false },
  cancelled: { cancelled: true, shipped: false, lost: false },
  returned: { cancelled: false, shipped: true, lost: true },
};
