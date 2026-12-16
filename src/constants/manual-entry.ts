// The record types a manual entry can create (spec Q-MAN-1). Later milestones add
// their own types with the same form pattern.
export const MANUAL_ENTRY_RECORD_TYPES = [
  'order',
  'ad_spend',
  'settlement_line',
] as const;

export type ManualEntryRecordType = (typeof MANUAL_ENTRY_RECORD_TYPES)[number];

// The stable codes a schema reports for a field. The UI translates each one; the
// schemas never write English sentences.
export const ENTRY_ERRORS = {
  required: 'required',
  wholeNumber: 'wholeNumber',
  positive: 'positive',
  nonNegative: 'nonNegative',
  invalidDay: 'invalidDay',
  invalidTime: 'invalidTime',
  futureTime: 'futureTime',
  invalidStatus: 'invalidStatus',
  invalidOutcome: 'invalidOutcome',
  lineRequired: 'lineRequired',
  discountTooHigh: 'discountTooHigh',
  orderOrLineRequired: 'orderOrLineRequired',
  tooLong: 'tooLong',
} as const;

// An order time may be at most this far ahead of now (spec edge cases).
export const FUTURE_TIME_LIMIT_MS = 24 * 60 * 60 * 1000;

// Longest text a manual entry keeps, in characters, after trimming.
export const ENTRY_ID_MAX_LENGTH = 64;
export const ENTRY_TEXT_MAX_LENGTH = 200;
export const ENTRY_NOTE_MAX_LENGTH = 500;

// Lines of one order, as a sanity limit for a form.
export const ENTRY_MAX_LINES = 200;

// The page that adds records by hand, under the locale prefix.
export const MANUAL_ENTRY_PATH = '/settings/manual-entry';

// Where a manually entered record comes from (`record_source`).
export const MANUAL_ENTRY_SOURCE_CODE = 'manual_entry';

// The change-log action of a saved manual entry (Q-LOG-1).
export const MANUAL_ENTRY_ACTION = 'manual_entry.created';

// The change-log action of an Admin's edit of a hand-entered order (spec T-139 design, Q3, Q6).
export const MANUAL_ORDER_UPDATE_ACTION = 'manual_order.updated';
