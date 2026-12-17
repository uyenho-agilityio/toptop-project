import { describe, expect, it } from 'vitest';
import { affiliateLinesOf, checkAffiliateRows } from '../import-affiliate';
import type { ImportFileRow } from '@/types';

// Checks every row of a TikTok Shop affiliate orders file before anything is written
// (spec m2-import-entry, Q-IMP-3, Q-DUP-1). One row is one SKU of an order paid to a
// creator. Each row is a map of file column name to text.
const validValues = (overrides: Record<string, string> = {}) => ({
  'ID đơn hàng': '587222406833669326',
  'ID SKU': '1738572406781347406',
  'Tên sản phẩm': 'FAKE product',
  'Tên SKU': 'FAKE variation',
  'Trạng thái đơn hàng': 'Đã quyết toán',
  'Tên người dùng nhà sáng tạo': 'fake_creator',
  'Số tiền thanh toán': '2808750',
  'Thanh toán hoa hồng tiêu chuẩn ước tính': '84263',
  'Thanh toán hoa hồng tiêu chuẩn thực tế': '84263',
  'Thanh toán hoa hồng Quảng cáo cửa hàng ước tính': '',
  'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế': '',
  'Thời gian thanh toán': '20/11/2026 22:13:04',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): ImportFileRow => ({
  row: rowNumber,
  values: validValues(overrides),
});

describe('checkAffiliateRows', () => {
  it('should pass rows that are all valid', () => {
    expect(
      checkAffiliateRows([row(2), row(3, { 'ID SKU': '1738572406781347407' })]),
    ).toEqual({ ok: true });
  });

  it('should refuse a row with no SKU id, with its row and column', () => {
    expect(checkAffiliateRows([row(2, { 'ID SKU': '' })])).toEqual({
      ok: false,
      problems: [{ row: 2, column: 'ID SKU', reason: 'required' }],
    });
  });

  it('should refuse a commission that is not a whole amount', () => {
    expect(
      checkAffiliateRows([
        row(2, { 'Thanh toán hoa hồng tiêu chuẩn thực tế': '84.5' }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 2,
          column: 'Thanh toán hoa hồng tiêu chuẩn thực tế',
          reason: 'wholeNumber',
        },
      ],
    });
  });

  it('should refuse two rows with the same order and SKU, pointing at the first', () => {
    expect(checkAffiliateRows([row(2), row(3)])).toEqual({
      ok: false,
      problems: [
        {
          row: 3,
          column: 'ID SKU',
          reason: 'duplicateKey',
          related: 2,
        },
      ],
    });
  });

  it('should keep another SKU of the same order', () => {
    expect(
      checkAffiliateRows([row(2), row(3, { 'ID SKU': '1738572406781347407' })]),
    ).toEqual({ ok: true });
  });
});

describe('affiliateLinesOf', () => {
  it('should read the paid day from a dd/mm/yyyy hh:mm:ss time', () => {
    const [line] = affiliateLinesOf([row(2)]);
    expect(line.paidDate).toBe('2026-11-20');
  });

  it('should read a blank commission as null, not 0', () => {
    const [line] = affiliateLinesOf([
      row(2, { 'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế': '' }),
    ]);
    expect(line.shopAdCommissionActual).toBeNull();
    expect(line.commissionActual).toBe(84263);
  });

  it('should keep the order, SKU and creator of each line', () => {
    const [line] = affiliateLinesOf([row(2)]);
    expect(line).toMatchObject({
      row: 2,
      platformOrderId: '587222406833669326',
      skuId: '1738572406781347406',
      creatorName: 'fake_creator',
      orderStatus: 'Đã quyết toán',
      paidAmount: 2808750,
    });
  });
});

describe('checkAffiliateRows ids as text', () => {
  it('should refuse an order ID in scientific notation, with its row and column', () => {
    expect(checkAffiliateRows([row(2, { 'ID đơn hàng': '5.77E+17' })])).toEqual(
      {
        ok: false,
        problems: [{ row: 2, column: 'ID đơn hàng', reason: 'scientificId' }],
      },
    );
  });

  it('should refuse an ID SKU that is not all digits', () => {
    expect(checkAffiliateRows([row(2, { 'ID SKU': 'SKU-2' })])).toEqual({
      ok: false,
      problems: [{ row: 2, column: 'ID SKU', reason: 'notDigits' }],
    });
  });
});
