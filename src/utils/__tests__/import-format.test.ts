import { describe, expect, it } from 'vitest';
import { TIKTOK_ORDERS_FORMAT } from '@/constants';
import {
  detectFileFormat,
  matchHeaders,
  normalizeHeader,
} from '../import-format';

// Headers are compared ignoring case, accents and spacing, and column order does
// not matter (spec Q-IMP-6). A missing required column is reported; an extra column
// is kept in `raw` and reported too.
const orderHeaders = () =>
  TIKTOK_ORDERS_FORMAT.columns.map(column => column.name);

describe('normalizeHeader', () => {
  it('should ignore case and surrounding or repeated spaces', () => {
    expect(normalizeHeader('  Order   ID ')).toBe('order id');
  });

  it('should ignore Vietnamese accents, including đ', () => {
    expect(normalizeHeader('Mã đơn hàng')).toBe('ma don hang');
  });
});

describe('matchHeaders', () => {
  it('should find no missing or extra column when the headers match in another order', () => {
    const headers = [...orderHeaders()].reverse();
    expect(matchHeaders(headers, TIKTOK_ORDERS_FORMAT)).toEqual({
      missing: [],
      extra: [],
    });
  });

  it('should report a required column that is missing', () => {
    const headers = orderHeaders().filter(name => name !== 'Quantity');
    expect(matchHeaders(headers, TIKTOK_ORDERS_FORMAT).missing).toEqual([
      'Quantity',
    ]);
  });

  it('should report an optional column that is missing without refusing it', () => {
    const headers = orderHeaders().filter(name => name !== 'Buyer Username');
    expect(matchHeaders(headers, TIKTOK_ORDERS_FORMAT)).toEqual({
      missing: [],
      extra: [],
    });
  });

  it('should report a column the format does not know', () => {
    const headers = [...orderHeaders(), 'Shop Note'];
    expect(matchHeaders(headers, TIKTOK_ORDERS_FORMAT).extra).toEqual([
      'Shop Note',
    ]);
  });
});

describe('detectFileFormat', () => {
  it('should detect the orders format from its headers', () => {
    expect(detectFileFormat(orderHeaders())).toBe(TIKTOK_ORDERS_FORMAT);
  });

  it('should detect no format when a required column is missing', () => {
    const headers = orderHeaders().filter(name => name !== 'Order ID');
    expect(detectFileFormat(headers)).toBeNull();
  });

  it('should detect no format for unrelated headers', () => {
    expect(detectFileFormat(['Date', 'Amount'])).toBeNull();
  });
});
