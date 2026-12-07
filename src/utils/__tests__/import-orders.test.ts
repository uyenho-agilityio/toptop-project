import { describe, expect, it } from 'vitest';
import { checkOrderRows, type OrderFileRow } from '../import-orders';

// Checks every row of an orders file before anything is written (spec Q-IMP-3,
// Q-IMP-7, Q-DUP-2). Each row is a map of file column name to text.
const validValues = (overrides: Record<string, string> = {}) => ({
  'Order ID': 'FAKE-1001',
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

describe('checkOrderRows', () => {
  it('should pass rows that are all valid', () => {
    expect(
      checkOrderRows([row(3), row(4, { 'SKU ID': '9000000002' })]),
    ).toEqual({
      ok: true,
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
    const result = checkOrderRows([row(3, { 'Order ID': '  ' })]);
    expect(result).toEqual({
      ok: false,
      problems: [{ row: 3, column: 'Order ID', reason: 'required' }],
    });
  });

  it('should refuse a repeated line and name the first row', () => {
    const result = checkOrderRows([row(3), row(14)]);
    expect(result).toEqual({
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
