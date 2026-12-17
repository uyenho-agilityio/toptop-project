import { describe, expect, it } from 'vitest';
import {
  TIKTOK_ORDERS_FORMAT,
  TIKTOK_UNSETTLED_FORMAT,
  type FileFormat,
} from '@/constants';
import { findMisplacedHeader } from '../import-header';

// A stray line above the column header (spec Q-IMP-4): the header is found a few lines
// lower than the format expects. Each line is a row of the file, counted from 1.
const headerOf = (format: FileFormat) =>
  format.columns.map(column => column.name).join(',');
const stray = (text: string) => `${text},,`;

const ordersAt = (line: number) =>
  [
    ...Array.from({ length: line - 1 }, (_, index) =>
      stray(`Note ${index + 1}`),
    ),
    headerOf(TIKTOK_ORDERS_FORMAT),
    'description,description',
  ].join('\n');

describe('findMisplacedHeader', () => {
  it('should pass a file whose header is on the expected row', () => {
    expect(findMisplacedHeader(ordersAt(1))).toBeNull();
  });

  it('should name the header row and the expected row when one line is above the header', () => {
    expect(findMisplacedHeader(ordersAt(2))).toEqual({ row: 2, expected: 1 });
  });

  it('should find a header up to 5 lines below the expected row', () => {
    expect(findMisplacedHeader(ordersAt(6))).toEqual({ row: 6, expected: 1 });
  });

  it('should pass a header more than 5 lines below the expected row', () => {
    expect(findMisplacedHeader(ordersAt(7))).toBeNull();
  });

  it('should pass the unsettled file whose header is on its expected row 5', () => {
    const text = [
      stray('Disclaimer'),
      stray('Download time'),
      stray('Count'),
      stray('Blank'),
      headerOf(TIKTOK_UNSETTLED_FORMAT),
    ].join('\n');
    expect(findMisplacedHeader(text)).toBeNull();
  });

  it('should name row 6 and expected row 5 when the unsettled header is one line too low', () => {
    const text = [
      stray('Disclaimer'),
      stray('Download time'),
      stray('Count'),
      stray('Blank'),
      stray('Extra'),
      headerOf(TIKTOK_UNSETTLED_FORMAT),
    ].join('\n');
    expect(findMisplacedHeader(text)).toEqual({ row: 6, expected: 5 });
  });

  it('should pass a file with no known header at all, leaving that to the missing-column check', () => {
    expect(findMisplacedHeader('Foo,Bar\n1,2')).toBeNull();
  });
});
