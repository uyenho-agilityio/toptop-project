import { describe, expect, it } from 'vitest';
import { checkIncomeRows, incomeLinesOf } from '../import-income';
import type { ImportFileRow } from '@/types';

// Checks every row of a TikTok Shop income file (sheet `Chi tiết đơn hàng`) before
// anything is written (spec Q-IMP-3, Q-IMP-7, Q-DUP-2). Each row is a map of file
// column name to text.
const validValues = (overrides: Record<string, string> = {}) => ({
  'ID đơn hàng/điều chỉnh': '587123175089669437',
  'Loại giao dịch': 'Đơn hàng',
  'Thời gian tạo đơn hàng': '2026/11/11',
  'Thời gian quyết toán đơn hàng': '2026/11/30',
  'Đơn vị tiền tệ': 'VND',
  'Tổng số tiền quyết toán': '362130',
  'Tổng doanh thu': '450000',
  'Tổng phí': '-87870',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): ImportFileRow => ({
  row: rowNumber,
  values: validValues(overrides),
});

describe('checkIncomeRows', () => {
  it('should pass rows that are all valid', () => {
    expect(
      checkIncomeRows([
        row(2),
        row(3, { 'ID đơn hàng/điều chỉnh': '587434058195699616' }),
      ]),
    ).toEqual({ ok: true });
  });

  it('should refuse a settled date that does not exist, with its row and column', () => {
    expect(
      checkIncomeRows([
        row(2, { 'Thời gian quyết toán đơn hàng': '2026/02/31' }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 2,
          column: 'Thời gian quyết toán đơn hàng',
          reason: 'invalidDay',
        },
      ],
    });
  });

  it('should refuse an amount that is not a whole number, and accept a negative one (a refund)', () => {
    expect(
      checkIncomeRows([
        row(2, { 'Tổng số tiền quyết toán': '12.5' }),
        row(3, {
          'ID đơn hàng/điều chỉnh': '587434058195699616',
          'Tổng số tiền quyết toán': '-5000',
        }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 2,
          column: 'Tổng số tiền quyết toán',
          reason: 'wholeNumber',
        },
      ],
    });
  });

  it('should report an empty required cell as required', () => {
    expect(
      checkIncomeRows([row(2, { 'ID đơn hàng/điều chỉnh': ' ' })]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 2,
          column: 'ID đơn hàng/điều chỉnh',
          reason: 'required',
        },
      ],
    });
  });

  it('should keep every row of an order that has different settled amounts', () => {
    expect(
      checkIncomeRows([
        row(104, { 'Tổng số tiền quyết toán': '362130' }),
        row(117, { 'Tổng số tiền quyết toán': '-87870' }),
        row(119, { 'Tổng số tiền quyết toán': '0' }),
      ]),
    ).toEqual({ ok: true });
  });

  it('should refuse two rows with the same order, settled date and amount, naming the first row', () => {
    expect(checkIncomeRows([row(104), row(117)])).toEqual({
      ok: false,
      problems: [
        {
          row: 117,
          column: 'ID đơn hàng/điều chỉnh',
          reason: 'duplicateKey',
          related: 104,
        },
      ],
    });
  });
});

describe('incomeLinesOf', () => {
  it('should map a checked row to a settled line, with the amounts and every column kept', () => {
    const [line] = incomeLinesOf([row(2)]);

    expect(line).toEqual({
      row: 2,
      platformOrderId: '587123175089669437',
      settledDate: '2026-11-30',
      netAmount: 362130,
      grossAmount: 450000,
      platformFee: -87870,
      transactionFee: null,
      shippingFee: null,
      withheldTax: null,
      raw: validValues(),
    });
  });

  it('should split the withheld VAT and personal income tax out of the total fee', () => {
    const [line] = incomeLinesOf([
      row(2, {
        'Tổng phí': '-1000',
        'Thuế GTGT do TikTok Shop khấu trừ': '-100',
        'Thuế TNCN do TikTok Shop khấu trừ': '-10',
      }),
    ]);

    expect(line.platformFee).toBe(-890);
    expect(line.withheldTax).toBe(-110);
  });

  it('should keep the total fee as the platform fee and the tax as null when the tax columns are blank', () => {
    const [line] = incomeLinesOf([
      row(2, {
        'Tổng phí': '-1000',
        'Thuế GTGT do TikTok Shop khấu trừ': '',
        'Thuế TNCN do TikTok Shop khấu trừ': '',
      }),
    ]);

    expect(line.platformFee).toBe(-1000);
    expect(line.withheldTax).toBeNull();
  });

  it('should read the seller shipping fee as the shipping fee, and keep a blank one as null', () => {
    const [withShipping, withoutShipping] = incomeLinesOf([
      row(2, { 'Phí vận chuyển của người bán': '-48000' }),
      row(3, { 'Phí vận chuyển của người bán': '' }),
    ]);

    expect(withShipping.shippingFee).toBe(-48000);
    expect(withoutShipping.shippingFee).toBeNull();
  });

  it('should take the transaction fee and the affiliate commission out of the total fee', () => {
    const [line] = incomeLinesOf([
      row(2, {
        'Tổng phí': '-1000',
        'Thuế GTGT do TikTok Shop khấu trừ': '-100',
        'Thuế TNCN do TikTok Shop khấu trừ': '-10',
        'Hoa hồng liên kết': '-200',
        'Phí giao dịch': '-300',
      }),
    ]);

    expect(line.transactionFee).toBe(-300);
    expect(line.platformFee).toBe(-390);
  });

  it('should keep the blank fee as null, not 0', () => {
    const [line] = incomeLinesOf([row(2, { 'Tổng phí': '' })]);
    expect(line.platformFee).toBeNull();
  });
});

describe('checkIncomeRows ids as text', () => {
  it('should refuse an order or adjustment ID in scientific notation, with its row and column', () => {
    expect(
      checkIncomeRows([row(3, { 'ID đơn hàng/điều chỉnh': '5.77E+17' })]),
    ).toEqual({
      ok: false,
      problems: [
        { row: 3, column: 'ID đơn hàng/điều chỉnh', reason: 'scientificId' },
      ],
    });
  });

  it('should refuse an order or adjustment ID that is not all digits', () => {
    expect(
      checkIncomeRows([row(3, { 'ID đơn hàng/điều chỉnh': 'ADJ-1001' })]),
    ).toEqual({
      ok: false,
      problems: [
        { row: 3, column: 'ID đơn hàng/điều chỉnh', reason: 'notDigits' },
      ],
    });
  });
});
