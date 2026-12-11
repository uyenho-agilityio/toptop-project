// Purchase records (T-77, spec m3-suppliers, Q-PUR-1, Q-PUR-3). A record is "Waiting for
// delivery" until it is received (T-79) or "Cancelled" (kept, never deleted).
export const PURCHASE_RECORD_STATUSES = [
  'waiting',
  'received',
  'cancelled',
] as const;
export type PurchaseRecordStatus = (typeof PURCHASE_RECORD_STATUSES)[number];

// A line is bought in the item's stock unit or its purchase unit (Q-PUR-3).
export const PURCHASE_UNIT_KINDS = ['stock', 'purchase'] as const;
export type PurchaseUnitKind = (typeof PURCHASE_UNIT_KINDS)[number];

// The change-log record type of a purchase record (Q-LOG-1).
export const PURCHASE_RECORD_RECORD_TYPE = 'purchase_record';

// Record numbers look like PO-0001 (per Business).
export const PURCHASE_RECORD_NUMBER_PREFIX = 'PO';
export const PURCHASE_RECORD_NUMBER_DIGITS = 4;

// Quantities are whole numbers of at most this many; unit prices are whole VND.
export const PURCHASE_QUANTITY_MAX = 1000000;
export const PURCHASE_UNIT_PRICE_MAX = 1000000000000;
