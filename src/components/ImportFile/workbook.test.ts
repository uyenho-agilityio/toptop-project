// @vitest-environment node
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { openWorkbook, rangeFromCells } from './workbook';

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

describe('rangeFromCells', () => {
  it('should set the range to the cells that exist, when the declared range is shorter', () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['ID', 'Amount'],
      ['FAKE-1', 10],
      ['FAKE-2', 20],
      ['FAKE-3', 30],
    ]);
    sheet['!ref'] = 'A1:B2';

    rangeFromCells(sheet);

    expect(XLSX.utils.sheet_to_csv(sheet).split('\n')).toHaveLength(4);
  });
});

describe('openWorkbook id cells', () => {
  it('should write an 18-digit numeric ID cell in scientific form', () => {
    const workbook = openWorkbook(
      workbookBytes({ Orders: [['Order ID'], [576460752303423488]] }),
    );

    expect(workbook.csvOf('Orders').split('\n')[1]).toBe(
      '5.76460752303423E+17',
    );
  });

  it('should write a numeric ID cell of 12 digits as its full digits', () => {
    const workbook = openWorkbook(
      workbookBytes({ Orders: [['SKU ID'], [123456789012]] }),
    );

    expect(workbook.csvOf('Orders').split('\n')[1]).toBe('123456789012');
  });
});
