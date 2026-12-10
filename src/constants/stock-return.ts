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
