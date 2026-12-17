import {
  IMPORT_HEADER_LINES,
  KNOWN_FILE_FORMATS,
  type FileFormat,
} from '@/constants';
import { readCsvRows } from './csv-rows';
import { detectDelimiter } from './import-file';
import { matchHeaders } from './import-format';

// A header found lower than the row a format expects, because lines sit above it.
export type MisplacedHeader = { row: number; expected: number };

// The row a format expects its header on, counted from 1.
const expectedRowOf = (format: FileFormat) => format.headerRow ?? 1;

// The file-level check of a CSV text (spec Q-IMP-4): when no known format has its header
// on the expected row, but one has it a few lines lower, the lines above it are the
// problem. `null` when the header is in place, or when no known header is found at all
// (the row reader then reports the missing columns).
export const findMisplacedHeader = (text: string): MisplacedHeader | null => {
  const rows = readCsvRows(text, detectDelimiter(text));
  const hasHeaderAt = (format: FileFormat, row: number) =>
    matchHeaders(rows[row - 1] ?? [], format).missing.length === 0;

  if (
    KNOWN_FILE_FORMATS.some(format =>
      hasHeaderAt(format, expectedRowOf(format)),
    )
  )
    return null;

  for (const format of KNOWN_FILE_FORMATS) {
    const expected = expectedRowOf(format);
    for (
      let row = expected + 1;
      row <= expected + IMPORT_HEADER_LINES;
      row += 1
    )
      if (hasHeaderAt(format, row)) return { row, expected };
  }
  return null;
};
