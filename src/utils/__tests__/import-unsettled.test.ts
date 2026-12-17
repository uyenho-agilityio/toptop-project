import { describe, expect, it } from 'vitest';
import { checkUnsettledRows, unsettledLinesOf } from '../import-unsettled';
import type { ImportFileRow } from '@/types';

// Checks every row of a TikTok Shop unsettled-orders file before anything is written
// (spec Q-IMP-3, Q-IMP-7, Q-DUP-2). Each row is a map of file column name to text; the
// row numbers are the spreadsheet's (the header is row 5, data from row 6).
const validValues = (overrides: Record<string, string> = {}) => ({
  'Loại giao dịch': 'Đơn hàng',
  'ID đơn hàng/điều chỉnh': '587438599525008859',
  'Ngày tạo giao dịch': '2026/11/28',
  'Số tiền quyết toán ước tính': '5050',
  'Thời gian quyết toán dự kiến': '2026/12/16',
  'Lý do chưa quyết toán': 'Đã giao đơn hàng và đang chờ quyết toán',
  'ID SKU': '1737446404631266894',
  'Số lượng': '1',
  'Tổng doanh thu': '10000',
  'Tổng phí': '-4950',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): ImportFileRow => ({
  row: rowNumber,
  values: validValues(overrides),
});

describe('checkUnsettledRows', () => {
  it('should pass rows that are all valid', () => {
    expect(
      checkUnsettledRows([
        row(6),
        row(7, { 'ID đơn hàng/điều chỉnh': '587435877692311194' }),
      ]),
    ).toEqual({ ok: true });
  });

  it('should refuse an expected settle date that does not exist, with its row and column', () => {
    expect(
      checkUnsettledRows([
        row(6, { 'Thời gian quyết toán dự kiến': '2026/02/31' }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 6,
          column: 'Thời gian quyết toán dự kiến',
          reason: 'invalidDay',
        },
      ],
    });
  });

  it('should refuse an estimated amount that is not a whole number', () => {
    expect(
      checkUnsettledRows([row(6, { 'Số tiền quyết toán ước tính': '12.5' })]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 6,
          column: 'Số tiền quyết toán ước tính',
          reason: 'wholeNumber',
        },
      ],
    });
  });

  it('should refuse two rows of the same order and SKU, naming the first row', () => {
    expect(checkUnsettledRows([row(6), row(9)])).toEqual({
      ok: false,
      problems: [
        {
          row: 9,
          column: 'ID đơn hàng/điều chỉnh',
          reason: 'duplicateKey',
          related: 6,
        },
      ],
    });
  });

  it('should accept two SKUs of one order', () => {
    expect(
      checkUnsettledRows([row(6), row(7, { 'ID SKU': '1737446404631266895' })]),
    ).toEqual({ ok: true });
  });
});

describe('unsettledLinesOf', () => {
  it('should map a checked row to an unsettled line keyed by its order and SKU', () => {
    const [line] = unsettledLinesOf([row(6)]);

    expect(line).toEqual({
      row: 6,
      platformOrderId: '587438599525008859',
      lineReference: '1737446404631266894',
      expectedSettleDate: '2026-12-16',
      netAmount: 5050,
      grossAmount: 10000,
      platformFee: -4950,
      raw: validValues(),
    });
  });
});

describe('checkUnsettledRows ids as text', () => {
  it('should refuse an order ID in scientific notation, with its row and column', () => {
    expect(
      checkUnsettledRows([row(6, { 'ID đơn hàng/điều chỉnh': '5,77E+17' })]),
    ).toEqual({
      ok: false,
      problems: [
        { row: 6, column: 'ID đơn hàng/điều chỉnh', reason: 'scientificId' },
      ],
    });
  });

  it('should refuse an ID SKU in scientific notation, with its row and column', () => {
    expect(checkUnsettledRows([row(6, { 'ID SKU': '5.77E+17' })])).toEqual({
      ok: false,
      problems: [{ row: 6, column: 'ID SKU', reason: 'scientificId' }],
    });
  });

  it('should refuse an ID SKU that is not all digits', () => {
    expect(checkUnsettledRows([row(6, { 'ID SKU': 'SKU-1' })])).toEqual({
      ok: false,
      problems: [{ row: 6, column: 'ID SKU', reason: 'notDigits' }],
    });
  });
});
