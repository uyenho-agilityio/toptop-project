import { describe, expect, it } from 'vitest';
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS } from '@/constants';
import {
  checkImportFile,
  checkRowCount,
  decodeImportText,
  detectDelimiter,
  pickSheet,
  readFileType,
} from '../import-file';

// File-level checks of a platform report (spec Q-IMP-4): run before any row is read.
describe('readFileType', () => {
  it('should read csv and xlsx from the file name, in any letter case', () => {
    expect(readFileType('orders.csv')).toBe('csv');
    expect(readFileType('Report.XLSX')).toBe('xlsx');
  });

  it('should refuse .xls and any other or missing extension', () => {
    expect(readFileType('old.xls')).toBeNull();
    expect(readFileType('data.csv.xls')).toBeNull();
    expect(readFileType('notes.txt')).toBeNull();
    expect(readFileType('noextension')).toBeNull();
  });
});

describe('checkImportFile', () => {
  it('should pass a csv file under the size limit', () => {
    expect(checkImportFile({ name: 'orders.csv', size: 1024 })).toEqual([]);
  });

  it('should pass a csv file exactly at the size limit', () => {
    expect(
      checkImportFile({ name: 'orders.csv', size: IMPORT_MAX_BYTES }),
    ).toEqual([]);
  });

  it('should pass an xlsx file under the size limit', () => {
    expect(checkImportFile({ name: 'orders.xlsx', size: 1024 })).toEqual([]);
  });

  it('should refuse an unsupported type', () => {
    expect(checkImportFile({ name: 'orders.xls', size: 1024 })).toEqual([
      'unsupportedType',
    ]);
  });

  it('should refuse a file over the size limit', () => {
    expect(
      checkImportFile({ name: 'orders.csv', size: IMPORT_MAX_BYTES + 1 }),
    ).toEqual(['tooLarge']);
  });

  it('should list every file-level problem at once', () => {
    expect(
      checkImportFile({ name: 'orders.xls', size: IMPORT_MAX_BYTES + 1 }),
    ).toEqual(['unsupportedType', 'tooLarge']);
  });
});

describe('checkRowCount', () => {
  it('should refuse a file with no data rows', () => {
    expect(checkRowCount(0)).toBe('noRows');
  });

  it('should pass one row and the most rows allowed', () => {
    expect(checkRowCount(1)).toBeNull();
    expect(checkRowCount(IMPORT_MAX_ROWS)).toBeNull();
  });

  it('should refuse more rows than allowed', () => {
    expect(checkRowCount(IMPORT_MAX_ROWS + 1)).toBe('tooManyRows');
  });
});

// Text must be UTF-8, with or without a byte order mark (Q-IMP-4).
describe('decodeImportText', () => {
  it('should read UTF-8 text with Vietnamese letters', () => {
    const bytes = new TextEncoder().encode('Mã đơn,Số lượng');
    expect(decodeImportText(bytes)).toBe('Mã đơn,Số lượng');
  });

  it('should read UTF-8 text that starts with a byte order mark, without the mark', () => {
    const bytes = new Uint8Array([
      0xef,
      0xbb,
      0xbf,
      ...new TextEncoder().encode('Order ID,Status'),
    ]);
    expect(decodeImportText(bytes)).toBe('Order ID,Status');
  });

  it('should refuse bytes that are not UTF-8', () => {
    expect(decodeImportText(new Uint8Array([0x4d, 0xe1, 0x2c]))).toBeNull();
  });

  it('should refuse a Windows-1258 file, as an old Excel "Save as CSV" writes it', () => {
    // "Mã đơn,S" in Windows-1258: ã is 0xE3 and đ is 0xF0, which UTF-8 does not allow here.
    const bytes = new Uint8Array([
      0x4d, 0xe3, 0x20, 0xf0, 0x6f, 0x6e, 0x2c, 0x53,
    ]);
    expect(decodeImportText(bytes)).toBeNull();
  });
});

describe('detectDelimiter', () => {
  it('should detect a comma-separated header', () => {
    expect(detectDelimiter('Order ID,Status,Quantity\n1,a,2')).toBe(',');
  });

  it('should detect a semicolon-separated header', () => {
    expect(detectDelimiter('Order ID;Status;Quantity\r\n1;a;2')).toBe(';');
  });

  it('should detect a tab-separated header', () => {
    expect(detectDelimiter('Order ID\tStatus\n1\ta')).toBe('\t');
  });

  it('should not count separators inside quoted names', () => {
    expect(detectDelimiter('"Order, ID";Status')).toBe(';');
  });

  it('should fall back to a comma when the header has no separator', () => {
    expect(detectDelimiter('Order ID')).toBe(',');
  });
});

describe('pickSheet', () => {
  it('should use the only sheet of a workbook', () => {
    expect(pickSheet(['Orders'])).toEqual({ name: 'Orders' });
  });

  it('should refuse a workbook with no sheet', () => {
    expect(pickSheet([])).toEqual({ error: 'noSheet' });
  });

  it('should ask for a sheet when there are several and none is picked', () => {
    expect(pickSheet(['Orders', 'Lines'])).toEqual({
      error: 'sheetRequired',
    });
  });

  it('should use the sheet the Admin picked', () => {
    expect(pickSheet(['Orders', 'Lines'], 'Lines')).toEqual({ name: 'Lines' });
  });

  it('should refuse a picked sheet the workbook does not have', () => {
    expect(pickSheet(['Orders', 'Lines'], 'Summary')).toEqual({
      error: 'sheetNotFound',
    });
  });
});
