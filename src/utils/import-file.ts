import {
  IMPORT_DELIMITERS,
  IMPORT_FILE_ERRORS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  type ImportDelimiter,
  type ImportFileErrorCode,
  type ImportFileType,
} from '@/constants';

// File-level checks of a platform report (spec Q-IMP-4), run before any row is
// read. Each check returns a stable code; the UI shows the text for it.

// `csv` or `xlsx` from the file name, or `null` for any other type (`.xls` too).
export const readFileType = (name: string): ImportFileType | null => {
  const dot = name.lastIndexOf('.');
  if (dot === -1) return null;
  const extension = name.slice(dot + 1).toLowerCase();
  return extension === 'csv' || extension === 'xlsx' ? extension : null;
};

// Every file-level problem of a file, by name and size. An empty list passes.
export const checkImportFile = ({
  name,
  size,
}: {
  name: string;
  size: number;
}): ImportFileErrorCode[] => {
  const errors: ImportFileErrorCode[] = [];
  const type = readFileType(name);
  if (type === null) errors.push(IMPORT_FILE_ERRORS.unsupportedType);
  // Excel rows need a workbook reader, which is not in place yet (spec Q-IMP-4).
  else if (type === 'xlsx') errors.push(IMPORT_FILE_ERRORS.excelNotSupported);
  if (size > IMPORT_MAX_BYTES) errors.push(IMPORT_FILE_ERRORS.tooLarge);
  return errors;
};

// The check after the rows are read: at least one data row, at most the limit.
export const checkRowCount = (rows: number): ImportFileErrorCode | null => {
  if (rows === 0) return IMPORT_FILE_ERRORS.noRows;
  if (rows > IMPORT_MAX_ROWS) return IMPORT_FILE_ERRORS.tooManyRows;
  return null;
};

// The text of a CSV file, read as strict UTF-8. A byte order mark is dropped.
// Returns `null` when the bytes are not valid UTF-8.
export const decodeImportText = (bytes: Uint8Array): string | null => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

// The number of separators of one kind in a line, outside quoted text.
const countOutsideQuotes = (line: string, delimiter: ImportDelimiter) => {
  let inQuotes = false;
  let count = 0;
  for (const char of line) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && char === delimiter) count += 1;
  }
  return count;
};

// The separator that appears most in the header line. A line with none of them
// gives a comma, the usual one.
export const detectDelimiter = (text: string): ImportDelimiter => {
  const [header = ''] = text.split(/\r\n|\r|\n/, 1);
  let best: ImportDelimiter = ',';
  let bestCount = 0;
  for (const delimiter of IMPORT_DELIMITERS) {
    const count = countOutsideQuotes(header, delimiter);
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
};

// The sheet to read from an `.xlsx` workbook (Q-IMP-4). A picked sheet must exist;
// with one sheet that one is used; with several, the Admin must pick one.
export const pickSheet = (
  names: readonly string[],
  picked?: string,
): { name: string } | { error: ImportFileErrorCode } => {
  if (names.length === 0) return { error: IMPORT_FILE_ERRORS.noSheet };
  if (picked !== undefined) {
    return names.includes(picked)
      ? { name: picked }
      : { error: IMPORT_FILE_ERRORS.sheetNotFound };
  }
  if (names.length === 1) return { name: names[0] };
  return { error: IMPORT_FILE_ERRORS.sheetRequired };
};
