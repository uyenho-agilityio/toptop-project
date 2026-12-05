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
  noSheet: 'noSheet',
  sheetRequired: 'sheetRequired',
  sheetNotFound: 'sheetNotFound',
} as const;

export type ImportFileErrorCode =
  (typeof IMPORT_FILE_ERRORS)[keyof typeof IMPORT_FILE_ERRORS];
