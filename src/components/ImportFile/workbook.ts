import * as XLSX from 'xlsx';

// An `.xlsx` workbook read in the browser (spec m2-import-entry, Q-IMP-4). The import
// takes the text of one sheet as CSV, so the rows go through the same checks as a CSV
// file. The workbook is read here and never sent to the server as a file.

export type Workbook = {
  sheetNames: string[];
  /** The text of one sheet as CSV; an empty text for a sheet the workbook does not have. */
  csvOf: (sheetName: string) => string;
};

export const openWorkbook = (bytes: ArrayBuffer): Workbook => {
  const book = XLSX.read(new Uint8Array(bytes), { type: 'array' });
  return {
    sheetNames: book.SheetNames,
    csvOf: sheetName => {
      const sheet = book.Sheets[sheetName];
      return sheet ? XLSX.utils.sheet_to_csv(sheet) : '';
    },
  };
};
