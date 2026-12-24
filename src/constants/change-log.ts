// Rows per page of the change log (T-08, spec: 50 per page).
export const CHANGE_LOG_PAGE_SIZE = 50;

// The record types the change log names (Q-LOG-1). Also the CHECK list of the table.
export const CHANGE_RECORD_TYPES = [
  'shop',
  'connection',
  'import',
  'manual_entry',
  'member',
  'invitation',
  'inventory_item',
  'supplier',
  'purchase_record',
  'cost_setting',
  'unit_cost_estimate',
  'claim',
] as const;

export type ChangeRecordType = (typeof CHANGE_RECORD_TYPES)[number];

// The page that shows the change log, under the locale prefix.
export const CHANGE_LOG_PATH = '/settings/change-log';

// The highest page the change log accepts, so a huge page number is refused
// instead of reaching the database.
export const CHANGE_LOG_MAX_PAGE = 10_000;
