import { describe, expect, it } from 'vitest';
import { findDuplicateLines, lineKeyOf } from '../import-duplicates';

// A line of an order is identified by order id, SKU ID and variation (spec Q-DUP-2).
// Two rows of one file with the same line key refuse the file, and the problem names
// the row that came first.
describe('lineKeyOf', () => {
  it('should join the order id, SKU ID and variation, ignoring surrounding spaces', () => {
    expect(lineKeyOf(' FAKE-1 ', '9000', 'Đỏ ')).toBe(
      lineKeyOf('FAKE-1', '9000', 'Đỏ'),
    );
  });

  it('should tell apart lines that differ only in variation', () => {
    expect(lineKeyOf('FAKE-1', '9000', 'Đỏ')).not.toBe(
      lineKeyOf('FAKE-1', '9000', 'Xanh'),
    );
  });
});

describe('findDuplicateLines', () => {
  it('should find nothing when every line key is unique', () => {
    expect(
      findDuplicateLines([
        { row: 3, key: 'a' },
        { row: 4, key: 'b' },
        { row: 5, key: 'c' },
      ]),
    ).toEqual([]);
  });

  it('should name the later row and the first row of a repeated line', () => {
    expect(
      findDuplicateLines([
        { row: 3, key: 'a' },
        { row: 4, key: 'b' },
        { row: 14, key: 'a' },
      ]),
    ).toEqual([
      { row: 14, column: 'Order ID', reason: 'duplicateKey', related: 3 },
    ]);
  });

  it('should report every repeat of a line against its first row', () => {
    expect(
      findDuplicateLines([
        { row: 1, key: 'a' },
        { row: 3, key: 'a' },
        { row: 5, key: 'a' },
      ]),
    ).toEqual([
      { row: 3, column: 'Order ID', reason: 'duplicateKey', related: 1 },
      { row: 5, column: 'Order ID', reason: 'duplicateKey', related: 1 },
    ]);
  });
});
