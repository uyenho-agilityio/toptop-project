import type { ImportProblem } from '@/types';

// Repeated lines inside one file (spec Q-DUP-2). A line is one order id with one
// SKU ID and variation. Two rows of one file with the same line key refuse the file;
// each repeat is reported against the first row that had the key.

// The line key of a row: the three values, trimmed and joined with a character that
// cannot appear in them.
export const lineKeyOf = (
  orderId: string,
  skuId: string,
  variation: string,
): string =>
  [orderId, skuId, variation].map(value => value.trim()).join('\u001f');

export const findDuplicateLines = (
  lines: readonly { row: number; key: string }[],
): ImportProblem[] => {
  const firstRow = new Map<string, number>();
  const problems: ImportProblem[] = [];
  for (const line of lines) {
    const first = firstRow.get(line.key);
    if (first === undefined) {
      firstRow.set(line.key, line.row);
      continue;
    }
    problems.push({
      row: line.row,
      column: 'Order ID',
      reason: 'duplicateKey',
      related: first,
    });
  }
  return problems;
};
