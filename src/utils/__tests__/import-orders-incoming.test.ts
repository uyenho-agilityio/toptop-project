import { describe, expect, it } from 'vitest';
import { lineKeyOf } from '../import-duplicates';
import { incomingOrdersOf } from '../import-orders-incoming';
import type { OrderFileRow } from '../import-orders';

// The incoming orders of a checked file: rows grouped by order id, with the values an
// import compares and writes (spec Q-IMP-3, Q-IMP-10, Q-DUP-2).
const validValues = (overrides: Record<string, string> = {}) => ({
  'Order ID': 'FAKE-1001',
  'Order Status': 'Đã vận chuyển',
  'SKU ID': '9000000001',
  'Product Name': 'Fake A',
  Variation: 'Mặc định',
  Quantity: '2',
  'SKU Unit Original Price': '100000',
  'SKU Platform Discount': '',
  'SKU Seller Discount': '',
  'Created Time': '01/12/2026 09:00:00',
  Recipient: 'FAKE PERSON',
  ...overrides,
});

const row = (
  rowNumber: number,
  overrides: Record<string, string> = {},
): OrderFileRow => ({ row: rowNumber, values: validValues(overrides) });

describe('incomingOrdersOf', () => {
  it('should group rows by order id, in the order they first appear', () => {
    const orders = incomingOrdersOf([
      row(3),
      row(4, { 'Order ID': 'FAKE-1002', 'SKU ID': '9000000003' }),
      row(5, { 'SKU ID': '9000000002' }),
    ]);

    expect(orders.map(order => order.platformOrderId)).toEqual([
      'FAKE-1001',
      'FAKE-1002',
    ]);
    expect(orders[0].lines.map(line => line.row)).toEqual([3, 5]);
    expect(orders[1].lines.map(line => line.row)).toEqual([4]);
  });

  it('should map the status wording and the created time of the order header', () => {
    const [order] = incomingOrdersOf([row(3)]);

    expect(order.header).toEqual({
      status: 'shipping',
      orderTime: '2026-12-01T02:00:00.000Z',
    });
  });

  it('should read the line values, adding the platform and seller discounts', () => {
    const [order] = incomingOrdersOf([
      row(3, {
        'SKU Platform Discount': '5.000',
        'SKU Seller Discount': '2.000',
      }),
    ]);

    expect(order.lines[0].fields).toEqual({
      productName: 'Fake A',
      quantity: 2,
      unitPrice: 100000,
      discount: 7000,
    });
  });

  it('should count a blank discount as 0 and a blank product name as null', () => {
    const [order] = incomingOrdersOf([row(3, { 'Product Name': '  ' })]);

    expect(order.lines[0].fields).toEqual({
      productName: null,
      quantity: 2,
      unitPrice: 100000,
      discount: 0,
    });
  });

  it('should key each line like the duplicate check, with a blank variation as null', () => {
    const [order] = incomingOrdersOf([row(3), row(4, { Variation: '' })]);

    expect(order.lines[0]).toMatchObject({
      sku: '9000000001',
      variation: 'Mặc định',
      key: lineKeyOf('FAKE-1001', '9000000001', 'Mặc định'),
    });
    expect(order.lines[1]).toMatchObject({
      variation: null,
      key: lineKeyOf('FAKE-1001', '9000000001', ''),
    });
  });

  it('should keep the stored values of a row without the buyer columns', () => {
    const [order] = incomingOrdersOf([row(3)]);

    expect(order.lines[0].raw).toMatchObject({ 'Order ID': 'FAKE-1001' });
    expect(order.lines[0].raw).not.toHaveProperty('Recipient');
  });

  it('should carry the trimmed buyer username, or null when it is blank (T-149)', () => {
    const [withName, withBlank] = incomingOrdersOf([
      row(2, { 'Order ID': 'FAKE-1', 'Buyer Username': '  buyer_fake_1 ' }),
      row(3, { 'Order ID': 'FAKE-2', 'Buyer Username': '   ' }),
    ]);
    expect(withName.buyerUsername).toBe('buyer_fake_1');
    expect(withBlank.buyerUsername).toBeNull();
  });
});
