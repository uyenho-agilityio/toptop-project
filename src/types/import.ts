import type { ENTRY_ERRORS, ImportRowErrorCode } from '@/constants';

// One problem found in one row of a file: the row number in the file, the column
// (the field of the row), and the stable code of the reason.
export type ImportProblem = {
  row: number;
  column: string;
  reason: ImportRowErrorCode | (typeof ENTRY_ERRORS)[keyof typeof ENTRY_ERRORS];
  /** For a repeated line: the first row that had the same key. */
  related?: number;
};

// The result of checking every row of a file (spec Q-IMP-3): refused as a whole
// when any row has a problem, with every problem listed; nothing else is written.
export type ImportCheck =
  { ok: true } | { ok: false; problems: ImportProblem[] };

// One data row of a file: its number as the spreadsheet shows it, and its values by
// the file's column names.
export type ImportFileRow = { row: number; values: Record<string, string> };
