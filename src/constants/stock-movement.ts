// Stock movements (T-72, spec m3-inventory "Receipts, issues, adjustments").
// Every movement type the ledger holds. Order-driven types are written by T-73.
export const STOCK_MOVEMENT_TYPES = [
  'count',
  'receipt',
  'sale',
  'cancel_restock',
  'return_restock',
  'damage',
  'other_issue',
  'adjustment',
  'revaluation',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

// The types the Admin can post by hand from the screen.
export const MANUAL_MOVEMENT_TYPES = [
  'count',
  'receipt',
  'damage',
  'other_issue',
  'adjustment',
] as const;
export type ManualMovementType = (typeof MANUAL_MOVEMENT_TYPES)[number];

// The reasons for a hand-entered movement, shared by every manual type (design Q2).
export const STOCK_MOVEMENT_REASONS = [
  'damaged_in_transit',
  'lost',
  'found_on_recount',
  'supplier_short',
  'expired',
  'other',
] as const;
export type StockMovementReason = (typeof STOCK_MOVEMENT_REASONS)[number];

// The reason that needs a note.
export const OTHER_REASON = 'other';
