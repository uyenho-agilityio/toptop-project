import { describe, expect, it } from 'vitest';
import {
  checkOrderRows,
  mapOrderStatus,
  type OrderFileRow,
} from '../import-orders';

// Checks every row of a TikTok Shop orders file before anything is written (spec
// Q-IMP-3, Q-IMP-7, Q-DUP-2). Each row is a map of file column name to text.
const validValues = (overrides: Record<string, string> = {}) => ({
  'Order ID': '5870000001',
  'Order Status': 'Đã vận chuyển',
  'SKU ID': '9000000001',
  Variation: 'Mặc định',
  Quantity: '2',
  'SKU Unit Original Price': '100000',
  'Created Time': '01/12/2026 09:00:00',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): OrderFileRow => ({
  row: rowNumber,
  values: validValues(overrides),
});

describe('mapOrderStatus', () => {
  it('should map a known wording to its order status', () => {
    expect(mapOrderStatus('Đã vận chuyển')).toBe('shipping');
    expect(mapOrderStatus(' Đã hủy ')).toBe('cancelled');
    expect(mapOrderStatus('Đã hoàn tất')).toBe('completed');
    // The same letters with their accents as separate marks (NFD) map the same way.
    expect(mapOrderStatus('Đã hoàn tất'.normalize('NFD'))).toBe('completed');
  });

  it('should map no unknown wording', () => {
    expect(mapOrderStatus('Chờ xử lý')).toBeNull();
    expect(mapOrderStatus('')).toBeNull();
  });
});

describe('checkOrderRows', () => {
  it('should pass rows that are all valid', () => {
    expect(
      checkOrderRows([row(3), row(4, { 'SKU ID': '9000000002' })]),
    ).toEqual({ ok: true });
  });

  it('should list the problems in row order, whatever order the rows come in', () => {
    const check = checkOrderRows([
      row(5, { 'Order Status': 'Chờ xử lý' }),
      row(3, { 'Order Status': 'Chờ xử lý', 'SKU ID': '9000000002' }),
    ]);

    if (check.ok) throw new Error('the file should be refused');
    expect(check.problems.map(problem => problem.row)).toEqual([3, 5]);
  });

  it('should refuse a status it does not know, with its row and column', () => {
    expect(checkOrderRows([row(3, { 'Order Status': 'Chờ xử lý' })])).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'Order Status', reason: 'invalidStatus' }],
    });
  });

  it('should refuse a quantity that is not a whole number above 0, with its row and column', () => {
    expect(
      checkOrderRows([
        row(3),
        row(14, { 'SKU ID': '9000000002', Quantity: '0' }),
      ]),
    ).toEqual({
      ok: false,
      problems: [{ row: 14, column: 'Quantity', reason: 'positive' }],
    });
  });

  it('should refuse an amount with a fraction and a date that does not exist', () => {
    const result = checkOrderRows([
      row(3, {
        'SKU Unit Original Price': '12.5',
        'Created Time': '31/02/2026 09:00:00',
      }),
    ]);
    expect(result).toEqual({
      ok: false,
      problems: [
        { row: 3, column: 'SKU Unit Original Price', reason: 'wholeNumber' },
        { row: 3, column: 'Created Time', reason: 'invalidTime' },
      ],
    });
  });

  it('should report an empty required cell as required', () => {
    expect(checkOrderRows([row(3, { 'Order ID': '  ' })])).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'Order ID', reason: 'required' }],
    });
  });

  it('should refuse a discount that is not a whole number at or above 0, and accept a blank one', () => {
    expect(
      checkOrderRows([
        row(3, { 'SKU Platform Discount': '1.5' }),
        row(4, { 'SKU ID': '9000000004', 'SKU Seller Discount': '-2' }),
        row(5, {
          'SKU ID': '9000000005',
          'SKU Platform Discount': '',
          'SKU Seller Discount': '',
        }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        {
          row: 3,
          column: 'SKU Platform Discount',
          reason: 'wholeNumber',
        },
        {
          row: 4,
          column: 'SKU Seller Discount',
          reason: 'nonNegative',
        },
      ],
    });
  });

  it('should refuse a row whose status or created time differs from the first row of its order', () => {
    expect(
      checkOrderRows([
        row(3),
        row(4, { 'SKU ID': '9000000002', 'Order Status': 'Đã hủy' }),
        row(5, {
          'SKU ID': '9000000003',
          'Created Time': '02/12/2026 09:00:00',
        }),
      ]),
    ).toEqual({
      ok: false,
      problems: [
        { row: 4, column: 'Order Status', reason: 'orderConflict', related: 3 },
        { row: 5, column: 'Created Time', reason: 'orderConflict', related: 3 },
      ],
    });
  });

  it('should accept rows of one order with the same status and created time written differently', () => {
    expect(
      checkOrderRows([
        row(3),
        row(4, { 'SKU ID': '9000000002', 'Created Time': '1/12/2026 9:00:00' }),
      ]),
    ).toEqual({ ok: true });
  });

  it('should refuse a repeated line and name the first row', () => {
    expect(checkOrderRows([row(3), row(14)])).toEqual({
      ok: false,
      problems: [
        { row: 14, column: 'Order ID', reason: 'duplicateKey', related: 3 },
      ],
    });
  });

  it('should accept two lines of one order that differ in SKU or variation', () => {
    expect(
      checkOrderRows([
        row(3),
        row(4, { 'SKU ID': '9000000002' }),
        row(5, { Variation: 'Đỏ' }),
      ]),
    ).toEqual({ ok: true });
  });
});

describe('checkOrderRows ids as text', () => {
  it('should refuse an Order ID in scientific notation, with its row and column', () => {
    expect(checkOrderRows([row(3, { 'Order ID': '5.77E+17' })])).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'Order ID', reason: 'scientificId' }],
    });
  });

  it('should refuse a SKU ID in scientific notation with a decimal comma', () => {
    expect(checkOrderRows([row(3, { 'SKU ID': '5,77E+17' })])).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'SKU ID', reason: 'scientificId' }],
    });
  });

  it('should refuse an Order ID that is not all digits, with its row and column', () => {
    expect(checkOrderRows([row(3, { 'Order ID': 'ABC-1001' })])).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'Order ID', reason: 'notDigits' }],
    });
  });

  it('should accept an 18-digit order ID kept as text', () => {
    expect(
      checkOrderRows([row(3, { 'Order ID': '576460752303423488' })]),
    ).toEqual({ ok: true });
  });
});
