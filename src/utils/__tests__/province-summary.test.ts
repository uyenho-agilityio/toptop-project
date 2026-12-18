import { describe, expect, it } from 'vitest';
import type { OrderOutcome, PaymentMethod } from '@/constants';
import { summarizeProvinces, type ProvinceOrderRow } from '../province-summary';

// One order row as the server reads it for the period (T-140). `returnCost` is null when
// the cost is not known yet; the summary never turns an unknown cost into 0.
const order = (
  province: string | null,
  outcome: OrderOutcome,
  paymentMethod: PaymentMethod = 'cod',
  returnCost: number | null = null,
): ProvinceOrderRow => ({ province, outcome, paymentMethod, returnCost });

// `count` orders of one province with the same outcome and payment.
const many = (
  count: number,
  province: string | null,
  outcome: OrderOutcome,
  paymentMethod: PaymentMethod = 'cod',
  returnCost: number | null = null,
) =>
  Array.from({ length: count }, () =>
    order(province, outcome, paymentMethod, returnCost),
  );

const findRow = (rows: ReturnType<typeof summarizeProvinces>, unit: string) =>
  rows.find(row => row.province === unit);

// Per province: order count, failed-delivery and return rates over all of the province's
// orders in the period (spec Q-SAL-6). A province with fewer than 20 orders is marked
// little data and not ranked.
describe('summarizeProvinces', () => {
  it('should count orders and rates over all orders of the province', () => {
    const rows = summarizeProvinces(
      [
        ...many(4, 'Hà Nội', 'failed_delivery'),
        ...many(2, 'Hà Nội', 'return_refund'),
        ...many(14, 'Hà Nội', 'valid'),
      ],
      'all',
    );
    const hanoi = findRow(rows, 'Hà Nội');
    expect(hanoi?.orders).toBe(20);
    expect(hanoi?.failedDeliveryRate).toBeCloseTo(0.2);
    expect(hanoi?.returnRate).toBeCloseTo(0.1);
  });

  it('should map former provinces into one unit', () => {
    const rows = summarizeProvinces(
      [...many(12, 'Hà Giang', 'valid'), ...many(8, 'Tuyên Quang', 'valid')],
      'all',
    );
    expect(findRow(rows, 'Tuyên Quang')?.orders).toBe(20);
  });

  it('should split the failed-delivery rate by COD and Prepaid', () => {
    const rows = summarizeProvinces(
      [
        ...many(10, 'Đà Nẵng', 'failed_delivery', 'cod'),
        ...many(10, 'Đà Nẵng', 'valid', 'cod'),
        ...many(5, 'Đà Nẵng', 'valid', 'prepaid'),
      ],
      'all',
    );
    const danang = findRow(rows, 'Đà Nẵng');
    expect(danang?.failedDeliveryRateCod).toBeCloseTo(0.5);
    expect(danang?.failedDeliveryRatePrepaid).toBeCloseTo(0);
  });

  it('should show a payment split as null when the province has no order with that payment', () => {
    const rows = summarizeProvinces(many(20, 'Huế', 'valid', 'cod'), 'all');
    expect(findRow(rows, 'Huế')?.failedDeliveryRatePrepaid).toBeNull();
  });

  it('should count only the chosen payment in the main figures', () => {
    const rows = summarizeProvinces(
      [
        ...many(20, 'Lào Cai', 'failed_delivery', 'cod'),
        ...many(20, 'Lào Cai', 'valid', 'prepaid'),
      ],
      'prepaid',
    );
    const laoCai = findRow(rows, 'Lào Cai');
    expect(laoCai?.orders).toBe(20);
    expect(laoCai?.failedDeliveryRate).toBeCloseTo(0);
  });

  it('should mark a province with 19 orders as little data, not ranked, after the ranked ones', () => {
    const rows = summarizeProvinces(
      [
        ...many(19, 'Cao Bằng', 'failed_delivery'),
        ...many(20, 'Hà Tĩnh', 'valid'),
      ],
      'all',
    );
    const caoBang = findRow(rows, 'Cao Bằng');
    expect(caoBang?.littleData).toBe(true);
    expect(caoBang?.rank).toBe(2);
    expect(findRow(rows, 'Hà Tĩnh')?.rank).toBe(1);
  });

  it('should rank a province with 20 orders, highest failed-delivery rate first', () => {
    const rows = summarizeProvinces(
      [
        ...many(10, 'Hải Phòng', 'failed_delivery'),
        ...many(10, 'Hải Phòng', 'valid'),
        ...many(4, 'Quảng Ninh', 'failed_delivery'),
        ...many(16, 'Quảng Ninh', 'valid'),
        ...many(20, 'Nghệ An', 'valid'),
        ...many(19, 'Hà Tĩnh', 'failed_delivery'),
      ],
      'all',
    );
    const ranked = rows.filter(row => !row.littleData);
    expect(ranked.map(row => row.province)).toEqual([
      'Hải Phòng',
      'Quảng Ninh',
      'Nghệ An',
    ]);
    expect(ranked.map(row => row.rank)).toEqual([1, 2, 3]);
    expect(findRow(rows, 'Hà Tĩnh')?.rank).toBe(4);
  });

  it('should put the unknown province last, never ranked, even with many orders', () => {
    const rows = summarizeProvinces(
      [...many(30, null, 'failed_delivery'), ...many(20, 'Thanh Hóa', 'valid')],
      'all',
    );
    const last = rows[rows.length - 1];
    expect(last.isUnknown).toBe(true);
    expect(last.rank).toBeNull();
    expect(last.orders).toBe(30);
  });

  it('should keep a name not in the table as written and rank it like the others', () => {
    const rows = summarizeProvinces(many(20, 'Quận 7', 'valid'), 'all');
    const row = findRow(rows, 'Quận 7');
    expect(row?.rank).toBe(1);
    expect(row?.isUnknown).toBe(false);
  });

  it('should give the return cost as unknown, with the missing count, never 0', () => {
    const rows = summarizeProvinces(
      [
        ...many(2, 'Sơn La', 'return_refund', 'cod', 50_000),
        ...many(1, 'Sơn La', 'failed_delivery', 'cod', null),
        ...many(5, 'Sơn La', 'valid', 'cod', null),
      ],
      'all',
    );
    const row = findRow(rows, 'Sơn La');
    expect(row?.returnCost).toBeNull();
    expect(row?.returnCostMissingOrders).toBe(1);
  });

  it('should sum the return cost when every applicable order has a cost', () => {
    const rows = summarizeProvinces(
      [
        ...many(2, 'Điện Biên', 'return_refund', 'cod', 50_000),
        ...many(1, 'Điện Biên', 'failed_delivery', 'cod', 30_000),
        ...many(7, 'Điện Biên', 'valid', 'cod', null),
      ],
      'all',
    );
    const row = findRow(rows, 'Điện Biên');
    expect(row?.returnCost).toBe(130_000);
    expect(row?.returnCostMissingOrders).toBe(0);
  });

  it('should count the orders the return cost applies to, 0 when there are none', () => {
    const rows = summarizeProvinces(
      [
        ...many(2, 'Lạng Sơn', 'return_refund', 'cod', 50_000),
        ...many(5, 'Lạng Sơn', 'valid', 'cod', null),
        ...many(3, 'Quảng Ninh', 'valid', 'cod', null),
      ],
      'all',
    );
    expect(findRow(rows, 'Lạng Sơn')?.returnCostOrders).toBe(2);
    expect(findRow(rows, 'Quảng Ninh')?.returnCostOrders).toBe(0);
  });

  it('should show the split of the other payment as null when a payment is chosen', () => {
    const rows = summarizeProvinces(
      [
        ...many(10, 'Vĩnh Long', 'failed_delivery', 'cod'),
        ...many(10, 'Vĩnh Long', 'valid', 'prepaid'),
      ],
      'prepaid',
    );
    const row = findRow(rows, 'Vĩnh Long');
    expect(row?.failedDeliveryRateCod).toBeNull();
    expect(row?.failedDeliveryRatePrepaid).toBeCloseTo(0);
  });

  it('should take every rate of a chosen payment from that payment only', () => {
    const rows = summarizeProvinces(
      [
        ...many(10, 'Ninh Bình', 'failed_delivery', 'prepaid'),
        ...many(10, 'Ninh Bình', 'valid', 'prepaid'),
        ...many(20, 'Ninh Bình', 'valid', 'cod'),
      ],
      'prepaid',
    );
    const row = findRow(rows, 'Ninh Bình');
    expect(row?.orders).toBe(20);
    expect(row?.failedDeliveryRate).toBeCloseTo(0.5);
    expect(row?.failedDeliveryRatePrepaid).toBeCloseTo(0.5);
  });

  it('should give the order counts behind every rate', () => {
    const rows = summarizeProvinces(
      [
        ...many(4, 'Hà Nội', 'failed_delivery', 'cod'),
        ...many(1, 'Hà Nội', 'failed_delivery', 'prepaid'),
        ...many(2, 'Hà Nội', 'return_refund', 'cod'),
        ...many(15, 'Hà Nội', 'valid', 'cod'),
        ...many(3, 'Hà Nội', 'valid', 'prepaid'),
      ],
      'all',
    );
    const hanoi = findRow(rows, 'Hà Nội');
    expect(hanoi?.failedDeliveryCountCod).toBe(4);
    expect(hanoi?.codOrders).toBe(21);
    expect(hanoi?.failedDeliveryCountPrepaid).toBe(1);
    expect(hanoi?.prepaidOrders).toBe(4);
    expect(hanoi?.returnCount).toBe(2);
  });
});
