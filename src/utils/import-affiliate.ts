import { ENTRY_ERRORS, IMPORT_ROW_ERRORS } from '@/constants';
import type { ImportCheck, ImportFileRow, ImportProblem } from '@/types';
import { buildCheck } from './import-check';
import { idReasonOf } from './import-ids';
import { storedValuesOf } from './import-buyer';
import { parseDayText } from './entry-date';
import { parseVnd } from './vnd';

// Checks and reads the rows of a TikTok Shop affiliate orders file before anything is
// written (spec m2-import-entry, Q-IMP-3, Q-DUP-1). One row is one SKU of an order paid
// to a creator. Two rows with the same order and SKU refuse the file.

const E = ENTRY_ERRORS;

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

// The paid time is `dd/mm/yyyy hh:mm:ss`; only its day is kept.
const paidDayOf = (text: string): string | null =>
  parseDayText(text.split(' ')[0] ?? '');

// A commission or amount that may be blank (null) and is whole VND when given.
const amountProblem = (text: string): ImportProblem['reason'] | null =>
  text === '' || parseVnd(text) !== null ? null : E.wholeNumber;

// Columns that hold a whole-VND amount; a blank one is allowed.
const AMOUNT_COLUMNS = [
  'Số tiền thanh toán',
  'Thanh toán hoa hồng tiêu chuẩn ước tính',
  'Thanh toán hoa hồng tiêu chuẩn thực tế',
  'Thanh toán hoa hồng Quảng cáo cửa hàng ước tính',
  'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế',
] as const;

const problemsOf = (item: ImportFileRow): ImportProblem[] => {
  const problems: ImportProblem[] = [];
  const add = (column: string, reason: ImportProblem['reason']) =>
    problems.push({ row: item.row, column, reason });
  const { values } = item;

  for (const column of ['ID đơn hàng', 'ID SKU', 'Trạng thái đơn hàng']) {
    if (textOf(values, column) === '') add(column, E.required);
  }

  for (const column of ['ID đơn hàng', 'ID SKU']) {
    const reason = idReasonOf(textOf(values, column));
    if (reason) add(column, reason);
  }

  for (const column of AMOUNT_COLUMNS) {
    const reason = amountProblem(textOf(values, column));
    if (reason) add(column, reason);
  }

  const paid = textOf(values, 'Thời gian thanh toán');
  if (paid !== '' && paidDayOf(paid) === null)
    add('Thời gian thanh toán', E.invalidDay);
  return problems;
};

// The key of a line: the order and its SKU (spec Q-DUP-1).
const keyOf = (values: Record<string, string>) =>
  [textOf(values, 'ID đơn hàng'), textOf(values, 'ID SKU')].join('\u001f');

const duplicatesOf = (rows: readonly ImportFileRow[]): ImportProblem[] => {
  const firstRow = new Map<string, number>();
  const problems: ImportProblem[] = [];
  for (const item of rows) {
    const key = keyOf(item.values);
    const first = firstRow.get(key);
    if (first === undefined) {
      firstRow.set(key, item.row);
      continue;
    }
    problems.push({
      row: item.row,
      column: 'ID SKU',
      reason: IMPORT_ROW_ERRORS.duplicateKey,
      related: first,
    });
  }
  return problems;
};

export const checkAffiliateRows = (
  rows: readonly ImportFileRow[],
): ImportCheck =>
  buildCheck([...rows.flatMap(problemsOf), ...duplicatesOf(rows)]);

// One affiliate line as the import writes it. A blank amount is null, not 0; every
// column of the row is kept in `raw`.
export type AffiliateLine = {
  row: number;
  platformOrderId: string;
  skuId: string;
  productName: string | null;
  skuName: string | null;
  orderStatus: string;
  creatorName: string | null;
  paidAmount: number | null;
  commissionEstimate: number | null;
  commissionActual: number | null;
  shopAdCommissionEstimate: number | null;
  shopAdCommissionActual: number | null;
  paidDate: string | null;
  /** The day of the order time (`Thời gian đã tạo`), for the file period (T-148); null when blank. */
  orderDay: string | null;
  raw: Record<string, string>;
};

const optionalTextOf = (values: Record<string, string>, column: string) => {
  const text = textOf(values, column);
  return text === '' ? null : text;
};

const optionalAmountOf = (text: string): number | null =>
  text === '' ? null : (parseVnd(text) ?? null);

export const affiliateLinesOf = (
  rows: readonly ImportFileRow[],
): AffiliateLine[] =>
  rows.map(item => {
    const { values } = item;
    return {
      row: item.row,
      platformOrderId: textOf(values, 'ID đơn hàng'),
      skuId: textOf(values, 'ID SKU'),
      productName: optionalTextOf(values, 'Tên sản phẩm'),
      skuName: optionalTextOf(values, 'Tên SKU'),
      orderStatus: textOf(values, 'Trạng thái đơn hàng'),
      creatorName: optionalTextOf(values, 'Tên người dùng nhà sáng tạo'),
      paidAmount: optionalAmountOf(textOf(values, 'Số tiền thanh toán')),
      commissionEstimate: optionalAmountOf(
        textOf(values, 'Thanh toán hoa hồng tiêu chuẩn ước tính'),
      ),
      commissionActual: optionalAmountOf(
        textOf(values, 'Thanh toán hoa hồng tiêu chuẩn thực tế'),
      ),
      shopAdCommissionEstimate: optionalAmountOf(
        textOf(values, 'Thanh toán hoa hồng Quảng cáo cửa hàng ước tính'),
      ),
      shopAdCommissionActual: optionalAmountOf(
        textOf(values, 'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế'),
      ),
      orderDay: paidDayOf(textOf(values, 'Thời gian đã tạo')),
      paidDate: paidDayOf(textOf(values, 'Thời gian thanh toán')),
      raw: storedValuesOf(values),
    };
  });
