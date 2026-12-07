import { describe, expect, it } from 'vitest';
import { readCsvRows } from '../csv-rows';

// Splits CSV text into rows and cells (RFC 4180 style): quoted cells may hold the
// delimiter, a line break or a doubled quote; both LF and CRLF end a row.
describe('readCsvRows', () => {
  it('should split rows and cells on the delimiter', () => {
    expect(readCsvRows('a,b\n1,2', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('should keep a delimiter inside a quoted cell', () => {
    expect(readCsvRows('a,b\n1,"x, y"', ',')).toEqual([
      ['a', 'b'],
      ['1', 'x, y'],
    ]);
  });

  it('should read a doubled quote as one quote', () => {
    expect(readCsvRows('a\n"say ""hi"""', ',')).toEqual([['a'], ['say "hi"']]);
  });

  it('should keep a line break inside a quoted cell', () => {
    expect(readCsvRows('a,b\n"l1\nl2",2', ',')).toEqual([
      ['a', 'b'],
      ['l1\nl2', '2'],
    ]);
  });

  it('should read CRLF line ends and semicolon or tab delimiters', () => {
    expect(readCsvRows('a;b\r\n1;2\r\n', ';')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(readCsvRows('a\tb\n1\t2', '\t')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('should not add a row for the empty line at the end', () => {
    expect(readCsvRows('a,b\n1,2\n', ',')).toHaveLength(2);
  });
});
