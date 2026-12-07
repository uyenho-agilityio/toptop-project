import { describe, expect, it } from 'vitest';
import { TIKTOK_ORDERS_FORMAT, type FileFormat } from '@/constants';
import { readImportRows } from '../import-rows';

// Reads the rows of a file under one format (spec Q-IMP-6): the header row names the
// columns, the description row under it is skipped, and each row keeps its number in
// the file as a spreadsheet shows it (the header is row 1).
const headerLine = TIKTOK_ORDERS_FORMAT.columns.map(c => c.name);
const toLine = (cells: string[]) => cells.join(',');

const dataLine = (orderId: string, sku: string, quantity = '1') => {
  const values: Record<string, string> = {};
  for (const name of headerLine) values[name] = '';
  values['Order ID'] = orderId;
  values['SKU ID'] = sku;
  values['Quantity'] = quantity;
  return toLine(headerLine.map(name => values[name]));
};

const fileOf = (...lines: string[]) =>
  [
    toLine(headerLine),
    toLine(headerLine.map(() => 'description')),
    ...lines,
  ].join('\n');

describe('readImportRows', () => {
  it('should skip the description row and number each data row as the file shows it', () => {
    const result = readImportRows(
      fileOf(dataLine('FAKE-1', '9001'), dataLine('FAKE-2', '9002')),
      TIKTOK_ORDERS_FORMAT,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map(r => r.row)).toEqual([3, 4]);
    expect(result.rows[0].values['Order ID']).toBe('FAKE-1');
  });

  it('should refuse a file with a required column missing, and name it', () => {
    const without = headerLine.filter(name => name !== 'Quantity');
    const text = [toLine(without), toLine(without.map(() => 'x'))].join('\n');

    expect(readImportRows(text, TIKTOK_ORDERS_FORMAT)).toEqual({
      ok: false,
      errors: ['missingColumns'],
      missing: ['Quantity'],
    });
  });

  it('should refuse a file with no data row', () => {
    expect(readImportRows(fileOf(), TIKTOK_ORDERS_FORMAT)).toEqual({
      ok: false,
      errors: ['noRows'],
      missing: [],
    });
  });

  it('should skip a blank line between data rows', () => {
    const result = readImportRows(
      fileOf(dataLine('FAKE-1', '9001'), '', dataLine('FAKE-2', '9002')),
      TIKTOK_ORDERS_FORMAT,
    );
    expect(result.ok && result.rows.map(r => r.row)).toEqual([3, 5]);
  });

  it('should use the format description as a row only when the format has one', () => {
    const plain: FileFormat = {
      ...TIKTOK_ORDERS_FORMAT,
      descriptionRow: false,
    };
    const result = readImportRows(
      [toLine(headerLine), dataLine('FAKE-1', '9001')].join('\n'),
      plain,
    );
    expect(result.ok && result.rows.map(r => r.row)).toEqual([2]);
  });
});

describe('readImportRows with a header on a later row', () => {
  it('should read the header from its row and skip the rows above it', () => {
    const format: FileFormat = {
      ...TIKTOK_ORDERS_FORMAT,
      descriptionRow: false,
      headerRow: 4,
    };
    const result = readImportRows(
      [
        'disclaimer, not a header',
        'Download time,2026-12-07',
        '',
        toLine(headerLine),
        dataLine('FAKE-1', '9001'),
      ].join('\n'),
      format,
    );

    expect(result).toEqual({
      ok: true,
      rows: [
        { row: 5, values: expect.objectContaining({ 'Order ID': 'FAKE-1' }) },
      ],
    });
  });
});
