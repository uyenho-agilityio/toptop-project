import * as XLSX from 'xlsx';
import {
  TEMPLATE_COLUMNS,
  TEMPLATE_GUIDE_SHEET_NAME,
  TEMPLATE_SHEET_NAME,
  type TemplateColumn,
  type TemplateColumnKey,
  type TemplateFormat,
  type TemplateKind,
} from '@/constants';

// The template files (spec m3-catalog, T-39, Q-TPL-2). The pure part: the header row and
// the Guide sheet are built from the column list in `@/constants` and from the texts of
// the active language, which the screen passes in. Nothing here reads the locale.

// The texts of a template in one language. `formats` hold a `{max}` placeholder for the
// limit of a text column.
export type TemplateTexts = {
  columns: Record<TemplateColumnKey, { header: string; meaning: string }>;
  formats: Record<TemplateFormat, string>;
  guide: { column: string; required: string; format: string; meaning: string };
  yes: string;
  no: string;
};

const BOM = '﻿';
const LINE_END = '\r\n';

// The format text of one column, with its limit in place of `{max}`.
export const formatTextOf = (texts: TemplateTexts, column: TemplateColumn) =>
  texts.formats[column.format].replace('{max}', String(column.max ?? ''));

// The header row of a template, one header per column, in the column order.
export const templateHeaders = (
  kind: TemplateKind,
  texts: TemplateTexts,
): string[] =>
  TEMPLATE_COLUMNS[kind].map(column => texts.columns[column.key].header);

// A cell is quoted only when it holds a separator, a quote or a line break.
const csvCell = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

// The CSV template: UTF-8 with a byte order mark so Excel reads the text, and the
// header row only.
export const templateCsv = (kind: TemplateKind, texts: TemplateTexts): string =>
  `${BOM}${templateHeaders(kind, texts).map(csvCell).join(',')}${LINE_END}`;

// The Guide sheet: one line per column with its meaning, format and whether it is
// required (spec m2-import-entry, Q-TPL-1).
const guideRows = (kind: TemplateKind, texts: TemplateTexts) => [
  [
    texts.guide.column,
    texts.guide.required,
    texts.guide.format,
    texts.guide.meaning,
  ],
  ...TEMPLATE_COLUMNS[kind].map(column => [
    texts.columns[column.key].header,
    column.required ? texts.yes : texts.no,
    formatTextOf(texts, column),
    texts.columns[column.key].meaning,
  ]),
];

const GUIDE_COLUMN_WIDTHS = [
  { wch: 28 },
  { wch: 12 },
  { wch: 40 },
  { wch: 70 },
];

// The .xlsx template: the Template sheet with the header row only, and the Guide sheet.
export const templateWorkbook = (
  kind: TemplateKind,
  texts: TemplateTexts,
): ArrayBuffer => {
  const book = XLSX.utils.book_new();
  const template = XLSX.utils.aoa_to_sheet([templateHeaders(kind, texts)]);
  const guide = XLSX.utils.aoa_to_sheet(guideRows(kind, texts));
  guide['!cols'] = GUIDE_COLUMN_WIDTHS;
  XLSX.utils.book_append_sheet(book, template, TEMPLATE_SHEET_NAME);
  XLSX.utils.book_append_sheet(book, guide, TEMPLATE_GUIDE_SHEET_NAME);
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
};
