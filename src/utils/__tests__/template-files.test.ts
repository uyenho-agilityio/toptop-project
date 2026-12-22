// @vitest-environment node
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_COLUMN_KEYS,
  TEMPLATE_COLUMNS,
  TEMPLATE_FORMATS,
  TEMPLATE_GUIDE_SHEET_NAME,
  TEMPLATE_KINDS,
  TEMPLATE_SHEET_NAME,
} from '@/constants';
import {
  formatTextOf,
  templateCsv,
  templateHeaders,
  templateWorkbook,
  type TemplateTexts,
} from '../template-files';

// The template files (spec m3-catalog, T-39, Q-TPL-2): a CSV and an .xlsx with the
// header row only, in the active language. The .xlsx also has a Guide sheet with each
// column's meaning, format and whether it is required.

// Texts that name their key, so each test can see which text a cell came from.
const texts: TemplateTexts = {
  columns: Object.fromEntries(
    TEMPLATE_COLUMN_KEYS.map(key => [
      key,
      { header: `Header ${key}`, meaning: `Meaning ${key}` },
    ]),
  ) as TemplateTexts['columns'],
  formats: Object.fromEntries(
    TEMPLATE_FORMATS.map(format => [format, `Format ${format} up to {max}`]),
  ) as TemplateTexts['formats'],
  guide: {
    column: 'Column',
    required: 'Required',
    format: 'Format',
    meaning: 'Meaning',
  },
  yes: 'Yes',
  no: 'No',
};

const sheetRows = (bytes: ArrayBuffer, sheetName: string) => {
  const book = XLSX.read(new Uint8Array(bytes), { type: 'array' });
  return XLSX.utils.sheet_to_json<string[]>(book.Sheets[sheetName], {
    header: 1,
    defval: '',
  });
};

describe('templateHeaders', () => {
  it('should list the header of every column, in the order of the template', () => {
    expect(templateHeaders('opening_stock', texts)).toEqual([
      'Header itemCode',
      'Header quantity',
      'Header unitCost',
    ]);
  });

  it('should use the texts it is given, so the header follows the active language', () => {
    const headers = templateHeaders('inventory_items', {
      ...texts,
      columns: {
        ...texts.columns,
        name: { header: 'Tên', meaning: '' },
      },
    });

    expect(headers[0]).toBe('Tên');
  });
});

describe('formatTextOf', () => {
  it('should put the column limit in place of {max}', () => {
    const text = formatTextOf(texts, {
      key: 'name',
      required: true,
      format: 'text',
      max: 120,
    });

    expect(text).toBe('Format text up to 120');
  });

  it('should return a format with no limit as it is written', () => {
    const wholeNumbers = {
      ...texts,
      formats: { ...texts.formats, wholeNumber: 'Whole number, 0 or more' },
    };

    const text = formatTextOf(wholeNumbers, {
      key: 'quantity',
      required: true,
      format: 'wholeNumber',
    });

    expect(text).toBe('Whole number, 0 or more');
  });
});

describe('templateWorkbook with rows', () => {
  it('should write the header row and then one row per data row in the template sheet', () => {
    const bytes = templateWorkbook('platform_listings', texts, [
      { platformSkuId: 'PLATFORM-41', name: 'Ao so mi', quantity: '2' },
    ]);

    const rows = sheetRows(bytes, 'Template');
    expect(rows[0]).toEqual(templateHeaders('platform_listings', texts));
    expect(rows[1].slice(0, 3)).toEqual(['PLATFORM-41', '', 'Ao so mi']);
  });
});

describe('templateCsv', () => {
  it('should write a byte order mark, the header row and nothing else', () => {
    for (const kind of TEMPLATE_KINDS) {
      const csv = templateCsv(kind, texts);

      expect(csv.startsWith('﻿')).toBe(true);
      const lines = csv.slice(1).split('\r\n');
      expect(lines).toEqual([templateHeaders(kind, texts).join(','), '']);
    }
  });

  it('should write one line per data row, its cells in the column order, quoting a cell with a comma', () => {
    const csv = templateCsv('platform_listings', texts, [
      { platformSkuId: 'PLATFORM-41', name: 'Ao, do', quantity: '2' },
    ]);

    const lines = csv.slice(1).split('\r\n');
    expect(lines[1]).toBe('PLATFORM-41,,"Ao, do",,,,2');
    expect(lines[2]).toBe('');
  });

  it('should quote a header that holds a comma or a quote', () => {
    const csv = templateCsv('inventory_items', {
      ...texts,
      columns: {
        ...texts.columns,
        name: { header: 'Name, full "trade"', meaning: '' },
      },
    });

    expect(csv.split('\r\n')[0]).toContain('"Name, full ""trade"""');
  });
});

describe('templateWorkbook', () => {
  it('should hold the header row on the Template sheet and the guide on the Guide sheet', () => {
    const bytes = templateWorkbook('purchase_records', texts);

    const book = XLSX.read(new Uint8Array(bytes), { type: 'array' });
    expect(book.SheetNames).toEqual([
      TEMPLATE_SHEET_NAME,
      TEMPLATE_GUIDE_SHEET_NAME,
    ]);
    expect(sheetRows(bytes, TEMPLATE_SHEET_NAME)).toEqual([
      templateHeaders('purchase_records', texts),
    ]);
  });

  it('should write one guide line per column with whether it is required', () => {
    const bytes = templateWorkbook('purchase_records', texts);

    const guide = sheetRows(bytes, TEMPLATE_GUIDE_SHEET_NAME);
    expect(guide[0]).toEqual(['Column', 'Required', 'Format', 'Meaning']);
    expect(guide).toHaveLength(TEMPLATE_COLUMNS.purchase_records.length + 1);
    TEMPLATE_COLUMNS.purchase_records.forEach((column, index) => {
      expect(guide[index + 1]).toEqual([
        texts.columns[column.key].header,
        column.required ? 'Yes' : 'No',
        formatTextOf(texts, column),
        texts.columns[column.key].meaning,
      ]);
    });
  });

  it('should write a workbook for every kind', () => {
    for (const kind of TEMPLATE_KINDS) {
      const rows = sheetRows(
        templateWorkbook(kind, texts),
        TEMPLATE_SHEET_NAME,
      );

      expect(rows[0]).toEqual(templateHeaders(kind, texts));
    }
  });
});
