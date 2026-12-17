import {
  ENTRY_ERRORS,
  IMPORT_ROW_ERRORS,
  TIKTOK_ORDER_STATUS_TEXT,
} from '@/constants';
import type {
  ImportCheck,
  ImportFileRow,
  ImportProblem,
  OrderStatus,
} from '@/types';
import { buildCheck } from './import-check';
import { idReasonOf } from './import-ids';
import { findDuplicateLines, lineKeyOf } from './import-duplicates';
import { parseVietnamTimeText } from './entry-date';
import { parseQuantity } from './quantity';
import { parseVnd } from './vnd';

// Checks every row of a TikTok Shop orders file before anything is written (spec
// Q-IMP-3, Q-IMP-7, Q-DUP-2). Problems carry the file's column name and the code of
// the reason; the page translates them.

export type OrderFileRow = ImportFileRow;

const E = ENTRY_ERRORS;

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

const isWholeNumberText = (text: string) => /^-?\d+$/.test(text);

// The order status of a wording of the file, or `null` when the wording is not listed.
export const mapOrderStatus = (text: string): OrderStatus | null => {
  // Vietnamese accents can be stored as separate marks; compose them before the lookup.
  const status = TIKTOK_ORDER_STATUS_TEXT[text.trim().normalize('NFC')];
  return (status as OrderStatus | undefined) ?? null;
};

// The problems of one row, in column order.
const problemsOf = (row: OrderFileRow): ImportProblem[] => {
  const problems: ImportProblem[] = [];
  const add = (column: string, reason: ImportProblem['reason']) =>
    problems.push({ row: row.row, column, reason });
  const { values } = row;

  for (const column of ['Order ID', 'SKU ID']) {
    if (textOf(values, column) === '') add(column, E.required);
  }
  for (const column of ['Order ID', 'SKU ID']) {
    const reason = idReasonOf(textOf(values, column));
    if (reason) add(column, reason);
  }

  const status = textOf(values, 'Order Status');
  if (status === '') add('Order Status', E.required);
  else if (mapOrderStatus(status) === null)
    add('Order Status', E.invalidStatus);

  const quantity = textOf(values, 'Quantity');
  if (quantity === '') add('Quantity', E.required);
  else if (parseQuantity(quantity) === null)
    add(
      'Quantity',
      isWholeNumberText(quantity) && Number(quantity) <= 0
        ? E.positive
        : E.wholeNumber,
    );

  const price = textOf(values, 'SKU Unit Original Price');
  const amount = price === '' ? null : parseVnd(price);
  if (price === '') add('SKU Unit Original Price', E.required);
  else if (amount === null) add('SKU Unit Original Price', E.wholeNumber);
  else if (amount < 0) add('SKU Unit Original Price', E.nonNegative);

  // A blank discount counts as 0 on import; a filled one must be a whole amount >= 0.
  for (const column of ['SKU Platform Discount', 'SKU Seller Discount']) {
    const discount = textOf(values, column);
    if (discount === '') continue;
    const amount = parseVnd(discount);
    if (amount === null) add(column, E.wholeNumber);
    else if (amount < 0) add(column, E.nonNegative);
  }

  const created = textOf(values, 'Created Time');
  if (created === '') add('Created Time', E.required);
  else if (parseVietnamTimeText(created) === null)
    add('Created Time', E.invalidTime);

  return problems;
};

// The status and created time of a row as they are compared: the mapped status, and
// the time as an instant (so the same time written two ways is the same).
const headerKeyOf = (values: Record<string, string>) => {
  const time = parseVietnamTimeText(textOf(values, 'Created Time'));
  return {
    status: mapOrderStatus(textOf(values, 'Order Status')),
    time: time === null ? null : new Date(time).getTime(),
  };
};

// Rows of one order must agree on status and created time: the first row of the order
// is the reference, and a later row that differs is refused (the order is one record).
const orderConflictsOf = (rows: readonly OrderFileRow[]): ImportProblem[] => {
  const firstByOrder = new Map<string, OrderFileRow>();
  const conflicts: ImportProblem[] = [];
  for (const row of rows) {
    const orderId = textOf(row.values, 'Order ID');
    if (orderId === '') continue;
    const first = firstByOrder.get(orderId);
    if (!first) {
      firstByOrder.set(orderId, row);
      continue;
    }
    const mine = headerKeyOf(row.values);
    const theirs = headerKeyOf(first.values);
    const related = first.row;
    if (mine.status !== theirs.status)
      conflicts.push({
        row: row.row,
        column: 'Order Status',
        reason: IMPORT_ROW_ERRORS.orderConflict,
        related,
      });
    if (mine.time !== theirs.time)
      conflicts.push({
        row: row.row,
        column: 'Created Time',
        reason: IMPORT_ROW_ERRORS.orderConflict,
        related,
      });
  }
  return conflicts;
};

// The check of a whole file: every row's problems, then the repeated lines (Q-DUP-2)
// and the rows of one order that disagree (one order is one record).
export const checkOrderRows = (rows: readonly OrderFileRow[]): ImportCheck => {
  const rowProblems = rows.flatMap(problemsOf);
  const lines = rows.map(row => ({
    row: row.row,
    key: lineKeyOf(
      textOf(row.values, 'Order ID'),
      textOf(row.values, 'SKU ID'),
      textOf(row.values, 'Variation'),
    ),
  }));
  return buildCheck([
    ...rowProblems,
    ...findDuplicateLines(lines),
    ...orderConflictsOf(rows),
  ]);
};
