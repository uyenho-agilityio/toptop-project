import { describe, expect, it } from 'vitest';
import { orderListSearchSchema } from '../order-list';

const SHOP_ID = '00000000-0000-4000-8000-00000000000a';

describe('orderListSearchSchema', () => {
  it('should use the defaults when the URL has no order list params', () => {
    expect(orderListSearchSchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
      q: '',
      sort: 'date',
      dir: 'desc',
    });
  });

  it('should accept a page size of 20, 50 or 100 and fall back to 20 for any other', () => {
    expect(orderListSearchSchema.parse({ pageSize: '50' }).pageSize).toBe(50);
    expect(orderListSearchSchema.parse({ pageSize: '100' }).pageSize).toBe(100);
    expect(orderListSearchSchema.parse({ pageSize: '30' }).pageSize).toBe(20);
  });

  it('should read the page from the URL and fall back to page 1 for a bad page', () => {
    expect(orderListSearchSchema.parse({ page: '3' }).page).toBe(3);
    expect(orderListSearchSchema.parse({ page: 'abc' }).page).toBe(1);
    expect(orderListSearchSchema.parse({ page: '0' }).page).toBe(1);
  });

  it('should keep a known status and outcome and drop an unknown one', () => {
    const parsed = orderListSearchSchema.parse({
      status: 'cancelled',
      outcome: 'return_refund',
    });
    expect(parsed.status).toBe('cancelled');
    expect(parsed.outcome).toBe('return_refund');
    const bad = orderListSearchSchema.parse({
      status: 'bogus',
      outcome: 'bogus',
    });
    expect(bad.status).toBeUndefined();
    expect(bad.outcome).toBeUndefined();
  });

  it('should keep the Unclassified outcome as a filter value', () => {
    expect(
      orderListSearchSchema.parse({ outcome: 'unclassified' }).outcome,
    ).toBe('unclassified');
  });

  it('should keep a known platform and a shop id, and drop an unknown platform', () => {
    const parsed = orderListSearchSchema.parse({
      platform: 'shopee',
      shop: SHOP_ID,
    });
    expect(parsed.platform).toBe('shopee');
    expect(parsed.shop).toBe(SHOP_ID);
    expect(
      orderListSearchSchema.parse({ platform: 'lazada' }).platform,
    ).toBeUndefined();
  });

  it('should trim the search text', () => {
    expect(orderListSearchSchema.parse({ q: '  SKU-01  ' }).q).toBe('SKU-01');
  });

  it('should keep a sort key and direction and fall back to date desc for a bad one', () => {
    const parsed = orderListSearchSchema.parse({ sort: 'value', dir: 'asc' });
    expect(parsed.sort).toBe('value');
    expect(parsed.dir).toBe('asc');
    const bad = orderListSearchSchema.parse({ sort: 'product', dir: 'up' });
    expect(bad.sort).toBe('date');
    expect(bad.dir).toBe('desc');
  });

  it('should accept a real day for the date range and drop an impossible one', () => {
    expect(orderListSearchSchema.parse({ from: '2026-12-01' }).from).toBe(
      '2026-12-01',
    );
    expect(
      orderListSearchSchema.parse({ from: '2026-13-45' }).from,
    ).toBeUndefined();
  });

  it('should keep cancelledBy System and drop any other value', () => {
    expect(
      orderListSearchSchema.parse({ cancelledBy: 'System' }).cancelledBy,
    ).toBe('System');
    expect(
      orderListSearchSchema.parse({ cancelledBy: 'Buyer' }).cancelledBy,
    ).toBeUndefined();
  });
});
