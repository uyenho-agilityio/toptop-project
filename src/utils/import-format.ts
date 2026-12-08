import { FILE_FORMATS, type FileFormat } from '@/constants';

// Matches the headers of a file to a platform format (spec Q-IMP-6). Headers are
// compared ignoring case, accents and spacing, so column order and Vietnamese or
// English wording of the same name match. Pure: it reads the header row only.

// The comparable form of a header: lower case, no accents (đ becomes d), single spaces.
export const normalizeHeader = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

export type HeaderMatch = {
  /** Required columns of the format that the file does not have. */
  missing: string[];
  /** Columns of the file the format does not know; they are kept in `raw`. */
  extra: string[];
};

export const matchHeaders = (
  headers: readonly string[],
  format: FileFormat,
): HeaderMatch => {
  const known = new Set(format.columns.map(c => normalizeHeader(c.name)));
  const present = new Set(headers.map(normalizeHeader));
  const missing = format.columns
    .filter(c => c.required && !present.has(normalizeHeader(c.name)))
    .map(c => c.name);
  const extra = headers.filter(h => !known.has(normalizeHeader(h)));
  return { missing, extra };
};

// The first format whose required columns are all in the file, or `null`.
export const detectFileFormat = (
  headers: readonly string[],
  formats: readonly FileFormat[] = FILE_FORMATS,
): FileFormat | null =>
  formats.find(format => matchHeaders(headers, format).missing.length === 0) ??
  null;
