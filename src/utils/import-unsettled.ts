import { ENTRY_ERRORS, IMPORT_ROW_ERRORS } from '@/constants';
import type { ImportCheck, ImportFileRow, ImportProblem } from '@/types';
import { buildCheck } from './import-check';
import { idReasonOf } from './import-ids';
import { storedValuesOf } from './import-buyer';
import { parseDayText } from './entry-date';
import { parseVnd } from './vnd';

// Checks and reads the rows of a TikTok Shop unsettled-orders file before anything is
// written (spec Q-IMP-3, Q-IMP-7, Q-DUP-2). One row is one SKU of an order that has not
// settled yet; its amounts are estimates. Two rows with the same order and SKU refuse
// the file.

const E = ENTRY_ERRORS;

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

// The file writes days as `yyyy/mm/dd`; the shared day parser reads `yyyy-mm-dd`.
const dayOf = (text: string): string | null =>
  parseDayText(text.replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3'));

const problemsOf = (item: ImportFileRow): ImportProblem[] => {
  const problems: ImportProblem[] = [];
  const add = (column: string, reason: ImportProblem['reason']) =>
    problems.push({ row: item.row, column, reason });
  const { values } = item;

  for (const column of [
    'ID đơn hàng/điều chỉnh',
    'ID SKU',
    'Số tiền quyết toán ước tính',
    'Thời gian quyết toán dự kiến',
  ]) {
    if (textOf(values, column) === '') add(column, E.required);
  }

  for (const column of ['ID đơn hàng/điều chỉnh', 'ID SKU']) {
    const reason = idReasonOf(textOf(values, column));
    if (reason) add(column, reason);
  }

  const expected = textOf(values, 'Thời gian quyết toán dự kiến');
  if (expected !== '' && dayOf(expected) === null)
    add('Thời gian quyết toán dự kiến', E.invalidDay);

  const estimate = textOf(values, 'Số tiền quyết toán ước tính');
  if (estimate !== '' && parseVnd(estimate) === null)
    add('Số tiền quyết toán ước tính', E.wholeNumber);
  return problems;
};

const lineKeyOf = (values: Record<string, string>) =>
  [textOf(values, 'ID đơn hàng/điều chỉnh'), textOf(values, 'ID SKU')].join(
    '\u001f',
  );

const duplicatesOf = (rows: readonly ImportFileRow[]): ImportProblem[] => {
  const firstRow = new Map<string, number>();
  const problems: ImportProblem[] = [];
  for (const item of rows) {
    const key = lineKeyOf(item.values);
    const first = firstRow.get(key);
    if (first === undefined) {
      firstRow.set(key, item.row);
      continue;
    }
    problems.push({
      row: item.row,
      column: 'ID đơn hàng/điều chỉnh',
      reason: IMPORT_ROW_ERRORS.duplicateKey,
      related: first,
    });
  }
  return problems;
};

export const checkUnsettledRows = (
  rows: readonly ImportFileRow[],
): ImportCheck =>
  buildCheck([...rows.flatMap(problemsOf), ...duplicatesOf(rows)]);

// An unsettled line as the import writes it: the estimate is the net amount, and the
// SKU is the line reference. Every column of the row is kept in `raw`.
export type UnsettledLine = {
  row: number;
  platformOrderId: string;
  lineReference: string;
  expectedSettleDate: string;
  netAmount: number;
  grossAmount: number | null;
  platformFee: number | null;
  raw: Record<string, string>;
};

const optionalAmountOf = (text: string): number | null =>
  text === '' ? null : (parseVnd(text) ?? null);

export const unsettledLinesOf = (
  rows: readonly ImportFileRow[],
): UnsettledLine[] =>
  rows.map(item => {
    const { values } = item;
    return {
      row: item.row,
      platformOrderId: textOf(values, 'ID đơn hàng/điều chỉnh'),
      lineReference: textOf(values, 'ID SKU'),
      expectedSettleDate: dayOf(
        textOf(values, 'Thời gian quyết toán dự kiến'),
      ) as string,
      netAmount: parseVnd(
        textOf(values, 'Số tiền quyết toán ước tính'),
      ) as number,
      grossAmount: optionalAmountOf(textOf(values, 'Tổng doanh thu')),
      platformFee: optionalAmountOf(textOf(values, 'Tổng phí')),
      raw: storedValuesOf(values),
    };
  });
