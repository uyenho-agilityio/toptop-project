import {
  IMPORT_FILE_ERRORS,
  type FileFormat,
  type ImportFileErrorCode,
} from '@/constants';
import type { ImportFileRow } from '@/types';
import { readCsvRows } from './csv-rows';
import { checkRowCount, detectDelimiter } from './import-file';
import { matchHeaders } from './import-format';

// Reads the data rows of a CSV file under one format (spec Q-IMP-6). The first line is
// the header; the description line under it is skipped when the format has one; blank
// lines are skipped. Each row keeps its number as a spreadsheet shows it.

export type ReadRows =
  | { ok: true; rows: ImportFileRow[] }
  | {
      ok: false;
      errors: ImportFileErrorCode[];
      /** Required columns of the format that the file does not have. */
      missing: string[];
    };

export const readImportRows = (text: string, format: FileFormat): ReadRows => {
  const cells = readCsvRows(text, detectDelimiter(text));
  const headerRow = format.headerRow ?? 1;
  const headers = cells[headerRow - 1] ?? [];
  const { missing } = matchHeaders(headers, format);
  if (missing.length > 0) {
    return { ok: false, errors: [IMPORT_FILE_ERRORS.missingColumns], missing };
  }

  const lastBeforeData =
    headerRow + (format.skipLines ?? (format.descriptionRow ? 1 : 0));
  const rows: ImportFileRow[] = [];
  cells.forEach((line, index) => {
    const number = index + 1;
    if (number <= lastBeforeData) return;
    if (line.every(cell => cell.trim() === '')) return;
    const values: Record<string, string> = {};
    headers.forEach((header, column) => {
      values[header] = line[column] ?? '';
    });
    rows.push({ row: number, values });
  });

  const rowError = checkRowCount(rows.length);
  if (rowError) return { ok: false, errors: [rowError], missing: [] };
  return { ok: true, rows };
};
