import { ENTRY_ERRORS, IMPORT_ROW_ERRORS } from '@/constants';
import type { ImportCheck, ImportFileRow, ImportProblem } from '@/types';
import { buildCheck } from './import-check';
import { idReasonOf } from './import-ids';
import { storedValuesOf } from './import-buyer';
import { parseDayText } from './entry-date';
import { parseVnd } from './vnd';

// Checks and reads the rows of a TikTok Shop income file (sheet `Chi tiết đơn hàng`)
// before anything is written (spec Q-IMP-3, Q-IMP-7, Q-DUP-2). One row is one order or
// adjustment as settled. Two rows with the same order, settled date and amount refuse
// the file; rows of one order with other settled dates or amounts are kept.

const E = ENTRY_ERRORS;

// Column names of the income file (sheet `Chi tiết đơn hàng`).
const TOTAL_FEE_COLUMN = 'Tổng phí';
const SELLER_SHIPPING_FEE_COLUMN = 'Phí vận chuyển của người bán';
const WITHHELD_VAT_COLUMN = 'Thuế GTGT do TikTok Shop khấu trừ';
const TRANSACTION_FEE_COLUMN = 'Phí giao dịch';
const AFFILIATE_COLUMN = 'Hoa hồng liên kết';
const WITHHELD_PERSONAL_INCOME_TAX_COLUMN = 'Thuế TNCN do TikTok Shop khấu trừ';

const textOf = (values: Record<string, string>, column: string) =>
  (values[column] ?? '').trim();

// The income file writes days as `yyyy/mm/dd`; the shared day parser reads `yyyy-mm-dd`.
const settledDayOf = (text: string): string | null =>
  parseDayText(text.replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, '$1-$2-$3'));

// A money amount that may be negative (a refund or an adjustment), in whole VND.
const amountProblem = (text: string): ImportProblem['reason'] | null =>
  parseVnd(text) === null ? E.wholeNumber : null;

const problemsOf = (item: ImportFileRow): ImportProblem[] => {
  const problems: ImportProblem[] = [];
  const add = (column: string, reason: ImportProblem['reason']) =>
    problems.push({ row: item.row, column, reason });
  const { values } = item;

  for (const column of [
    'ID đơn hàng/điều chỉnh',
    'Loại giao dịch',
    'Thời gian quyết toán đơn hàng',
    'Tổng số tiền quyết toán',
  ]) {
    if (textOf(values, column) === '') add(column, E.required);
  }

  for (const column of ['ID đơn hàng/điều chỉnh']) {
    const reason = idReasonOf(textOf(values, column));
    if (reason) add(column, reason);
  }

  const settled = textOf(values, 'Thời gian quyết toán đơn hàng');
  if (settled !== '' && settledDayOf(settled) === null)
    add('Thời gian quyết toán đơn hàng', E.invalidDay);

  const net = textOf(values, 'Tổng số tiền quyết toán');
  if (net !== '') {
    const reason = amountProblem(net);
    if (reason) add('Tổng số tiền quyết toán', reason);
  }
  return problems;
};

// The key of a settled line: order, settled date and settled amount (decision of the
// product owner, 2026-12-07; spec m1-data-model "Settlement lines from files").
const settledKeyOf = (values: Record<string, string>) =>
  [
    textOf(values, 'ID đơn hàng/điều chỉnh'),
    settledDayOf(textOf(values, 'Thời gian quyết toán đơn hàng')) ?? '',
    String(parseVnd(textOf(values, 'Tổng số tiền quyết toán')) ?? ''),
  ].join('\u001f');

const duplicatesOf = (rows: readonly ImportFileRow[]): ImportProblem[] => {
  const firstRow = new Map<string, number>();
  const problems: ImportProblem[] = [];
  for (const item of rows) {
    const key = settledKeyOf(item.values);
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

export const checkIncomeRows = (rows: readonly ImportFileRow[]): ImportCheck =>
  buildCheck([...rows.flatMap(problemsOf), ...duplicatesOf(rows)]);

// A settled line as the import writes it. The fields keep their file meaning; every
// column of the row is kept in `raw`. A blank optional amount is null, not 0.
export type IncomeLine = {
  row: number;
  platformOrderId: string;
  settledDate: string;
  netAmount: number;
  grossAmount: number | null;
  // Platform fees: the total fee less withheld taxes, affiliate commission and transaction fee.
  platformFee: number | null;
  // The transaction fee column, as the file writes it (negative when charged).
  transactionFee: number | null;
  // The seller shipping fee column, as the file writes it (negative when charged).
  shippingFee: number | null;
  // VAT and personal income tax withheld by the platform; null when the file has neither.
  withheldTax: number | null;
  raw: Record<string, string>;
};

const optionalAmountOf = (text: string): number | null =>
  text === '' ? null : (parseVnd(text) ?? null);

const withheldTaxOf = (values: Record<string, string>): number | null => {
  const vat = optionalAmountOf(textOf(values, WITHHELD_VAT_COLUMN));
  const personalIncomeTax = optionalAmountOf(
    textOf(values, WITHHELD_PERSONAL_INCOME_TAX_COLUMN),
  );
  if (vat === null && personalIncomeTax === null) return null;
  return (vat ?? 0) + (personalIncomeTax ?? 0);
};

// The total fee column holds the transaction fee, the platform service fees, logistics,
// the affiliate commission and the two withheld taxes. Checked on the sample income file:
// this split reproduces the total on 312 of 327 orders (the rest carry shipping items).
const platformFeeOf = (
  values: Record<string, string>,
  withheldTax: number | null,
): number | null => {
  const totalFee = optionalAmountOf(textOf(values, TOTAL_FEE_COLUMN));
  if (totalFee === null) return null;
  const affiliate = optionalAmountOf(textOf(values, AFFILIATE_COLUMN)) ?? 0;
  const transaction =
    optionalAmountOf(textOf(values, TRANSACTION_FEE_COLUMN)) ?? 0;
  return totalFee - (withheldTax ?? 0) - affiliate - transaction;
};

export const incomeLinesOf = (rows: readonly ImportFileRow[]): IncomeLine[] =>
  rows.map(item => {
    const { values } = item;
    const withheldTax = withheldTaxOf(values);
    return {
      row: item.row,
      platformOrderId: textOf(values, 'ID đơn hàng/điều chỉnh'),
      settledDate: settledDayOf(
        textOf(values, 'Thời gian quyết toán đơn hàng'),
      ) as string,
      netAmount: parseVnd(textOf(values, 'Tổng số tiền quyết toán')) as number,
      grossAmount: optionalAmountOf(textOf(values, 'Tổng doanh thu')),
      platformFee: platformFeeOf(values, withheldTax),
      transactionFee: optionalAmountOf(textOf(values, TRANSACTION_FEE_COLUMN)),
      shippingFee: optionalAmountOf(textOf(values, SELLER_SHIPPING_FEE_COLUMN)),
      withheldTax,
      raw: storedValuesOf(values),
    };
  });
