// @vitest-environment node
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { problemsWorkbook } from './problems-workbook';

// The row problems as an `.xlsx` file (spec m2-import-entry, T-37): the same rows as the
// CSV list, with the same protection against formulas.
const sheetRows = (bytes: ArrayBuffer) => {
  const book = XLSX.read(new Uint8Array(bytes), { type: 'array' });
  return XLSX.utils.sheet_to_json<string[]>(book.Sheets[book.SheetNames[0]], {
    header: 1,
  });
};

describe('problemsWorkbook', () => {
  it('should write a header and one row per problem, in order', () => {
    const rows = sheetRows(
      problemsWorkbook([
        {
          row: 3,
          column: 'Order Status',
          message: 'This status is not known yet.',
        },
        {
          row: 5,
          column: 'Quantity',
          message: 'Must be a whole number above 0.',
        },
      ]),
    );

    expect(rows).toEqual([
      ['Row', 'Column', 'Problem'],
      [3, 'Order Status', 'This status is not known yet.'],
      [5, 'Quantity', 'Must be a whole number above 0.'],
    ]);
  });

  it('should keep a problem text that starts like a formula as plain text', () => {
    const rows = sheetRows(
      problemsWorkbook([{ row: 7, column: 'Note', message: '=SUM(A1:A2)' }]),
    );

    expect(rows[1]).toEqual([7, 'Note', "'=SUM(A1:A2)"]);
  });
});
