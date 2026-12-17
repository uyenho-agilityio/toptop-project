import * as XLSX from 'xlsx';

// An `.xlsx` workbook read in the browser (spec m2-import-entry, Q-IMP-4). The import
// takes the text of one sheet as CSV, so the rows go through the same checks as a CSV
// file. The workbook is read here and never sent to the server as a file.

export type Workbook = {
  sheetNames: string[];
  /** The text of one sheet as CSV; an empty text for a sheet the workbook does not have. */
  csvOf: (sheetName: string) => string;
};

// Some platform files declare a sheet range shorter than their cells (the TikTok Shop
// income file says A1:U2 for 278 rows). SheetJS keeps every cell but exports only the
// declared range, so the range is widened to the cells that exist before the export.
export const rangeFromCells = (sheet: XLSX.WorkSheet): void => {
  const cells = Object.keys(sheet).filter(key => !key.startsWith('!'));
  if (cells.length === 0) return;
  let range: XLSX.Range | null = null;
  for (const address of cells) {
    const cell = XLSX.utils.decode_cell(address);
    if (range === null) {
      range = { s: { ...cell }, e: { ...cell } };
      continue;
    }
    range.s.r = Math.min(range.s.r, cell.r);
    range.s.c = Math.min(range.s.c, cell.c);
    range.e.r = Math.max(range.e.r, cell.r);
    range.e.c = Math.max(range.e.c, cell.c);
  }
  if (range !== null) sheet['!ref'] = XLSX.utils.encode_range(range);
};

// A numeric cell in a plain number format is written as the file holds it, not as Excel
// shows it (T-147). An integer of 15 digits or fewer is written as its full digits. A
// longer one was already rounded by Excel, so it is written in scientific form, which the
// ID check refuses (spec Q-IMP-11).
const spellOutIdCells = (sheet: XLSX.WorkSheet): void => {
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    const cell = sheet[address] as XLSX.CellObject;
    const format = typeof cell.z === 'string' ? cell.z : 'General';
    const plain = format === 'General' || /^(?:#|0|,)+$/.test(format);
    if (
      cell.t !== 'n' ||
      typeof cell.v !== 'number' ||
      !Number.isInteger(cell.v) ||
      !plain
    )
      continue;
    cell.w =
      Math.abs(cell.v) < 1e15
        ? String(cell.v)
        : cell.v.toExponential(14).toUpperCase();
  }
};

export const openWorkbook = (bytes: ArrayBuffer): Workbook => {
  const book = XLSX.read(new Uint8Array(bytes), { type: 'array' });
  return {
    sheetNames: book.SheetNames,
    csvOf: sheetName => {
      const sheet = book.Sheets[sheetName];
      if (!sheet) return '';
      rangeFromCells(sheet);
      spellOutIdCells(sheet);
      return XLSX.utils.sheet_to_csv(sheet);
    },
  };
};
