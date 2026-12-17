// Limits and codes of a platform file import (spec m2-import-entry.md, Q-IMP-2,
// Q-IMP-4, Q-IMP-6). The UI translates each code; the checks never write English.

// Largest file the import reads, in bytes, and most data rows one file may hold.
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 20000;

// The file types accepted. Not `.xls` (Q-IMP-4).
export const IMPORT_FILE_TYPES = ['csv', 'xlsx'] as const;
export type ImportFileType = (typeof IMPORT_FILE_TYPES)[number];

// Field separators a CSV may use. Tab comes first and semicolon before comma, so
// when a header line holds the same number of each, the tie goes to the separator
// Vietnamese spreadsheets use with decimal commas.
export const IMPORT_DELIMITERS = ['\t', ';', ','] as const;
export type ImportDelimiter = (typeof IMPORT_DELIMITERS)[number];

// The stable codes of a file-level refusal, before any row is read.
export const IMPORT_FILE_ERRORS = {
  unsupportedType: 'unsupportedType',
  tooLarge: 'tooLarge',
  noRows: 'noRows',
  tooManyRows: 'tooManyRows',
  notUtf8: 'notUtf8',
  missingColumns: 'missingColumns',
  headerNotOnRow: 'headerNotOnRow',
  unreadable: 'unreadable',
  noSheet: 'noSheet',
  sheetRequired: 'sheetRequired',
  sheetNotFound: 'sheetNotFound',
} as const;

// How many lines under a format's expected header row are searched for the header
// when a stray line sits above it.
export const IMPORT_HEADER_LINES = 5;

export type ImportFileErrorCode =
  (typeof IMPORT_FILE_ERRORS)[keyof typeof IMPORT_FILE_ERRORS];

// The reasons a row can be refused for, on top of the field codes of the entry
// schemas (ENTRY_ERRORS): a key that appears twice in one file (Q-DUP-2).
export const IMPORT_ROW_ERRORS = {
  duplicateKey: 'duplicateKey',
  orderConflict: 'orderConflict',
  scientificId: 'scientificId',
  notDigits: 'notDigits',
} as const;

export type ImportRowErrorCode =
  (typeof IMPORT_ROW_ERRORS)[keyof typeof IMPORT_ROW_ERRORS];

// The page that imports a platform file, under the locale prefix (Settings > Data import).
export const IMPORT_PATH = '/settings/import';

// What an orders import writes: the file kind of its batch, the record source of the
// rows it creates, and the change-log action of a finished batch (Q-LOG-1).
export const IMPORT_FILE_KIND = 'tiktok_shop_orders';
// What a settlement (income) import writes; its batch and its rows use this kind.
export const IMPORT_INCOME_FILE_KIND = 'tiktok_shop_income';
// What an unsettled-orders import writes: its batch kind, like the income kind.
export const IMPORT_UNSETTLED_FILE_KIND = 'tiktok_shop_unsettled';
// What an affiliate orders import writes: its batch kind and the commission rows it keeps.
export const IMPORT_AFFILIATE_FILE_KIND = 'tiktok_shop_affiliate';
// What a platform product file import writes: its batch kind (T-135, Q-MAP-3).
export const IMPORT_PRODUCTS_FILE_KIND = 'tiktok_shop_products';
export const IMPORT_SOURCE_CODE = 'import_file';
export const IMPORT_ACTION = 'import.completed';

// Most rows a preview lists; the counts cover every row of the file.
export const IMPORT_PREVIEW_ROWS = 20;

// Most row problems the page lists; the CSV download holds them all.
export const IMPORT_PROBLEM_ROWS = 20;

// Every file kind an import writes, in the order the history labels them (T-38).
export const IMPORT_FILE_KINDS = [
  IMPORT_FILE_KIND,
  IMPORT_INCOME_FILE_KIND,
  IMPORT_UNSETTLED_FILE_KIND,
  IMPORT_AFFILIATE_FILE_KIND,
  IMPORT_PRODUCTS_FILE_KIND,
] as const;
export type ImportFileKind = (typeof IMPORT_FILE_KINDS)[number];

// The highest page the history accepts, so a huge page number is refused instead of
// reaching the database.
export const IMPORT_HISTORY_MAX_PAGE = 10_000;

// The tabs of the import page: the file import, the template files and the history.
export const IMPORT_TABS = ['import', 'templates', 'history'] as const;
export type ImportTab = (typeof IMPORT_TABS)[number];
