// @vitest-environment node
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { openWorkbook } from './workbook';

// A workbook built in the test, as the platform's file would be read: its sheet names,
// and the text of one sheet as CSV for the import (spec m2-import-entry, Q-IMP-4).
const workbookBytes = (sheets: Record<string, unknown[][]>) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  }
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
};

describe('openWorkbook', () => {
  it('should list the sheet names in workbook order', () => {
    const workbook = openWorkbook(
      workbookBytes({
        Orders: [['Order ID']],
        Notes: [['Note']],
      }),
    );

    expect(workbook.sheetNames).toEqual(['Orders', 'Notes']);
  });

  it('should give the text of one sheet as CSV, quoting a cell with a comma', () => {
    const workbook = openWorkbook(
      workbookBytes({
        Orders: [
          ['Order ID', 'Product Name'],
          ['FAKE-1001', 'Shirt, blue'],
        ],
      }),
    );

    expect(workbook.csvOf('Orders')).toBe(
      'Order ID,Product Name\nFAKE-1001,"Shirt, blue"',
    );
  });

  it('should give an empty text for a sheet the workbook does not have', () => {
    const workbook = openWorkbook(workbookBytes({ Orders: [['Order ID']] }));

    expect(workbook.csvOf('Missing')).toBe('');
  });
});
