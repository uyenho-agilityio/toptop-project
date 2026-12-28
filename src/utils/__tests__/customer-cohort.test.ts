import { describe, expect, it } from 'vitest';
import { summarizeCohorts } from '../customer-cohort';

// Expected values are worked out by hand from the dates below (T-150, spec m4-customers
// Q-CUS-4, design rounds 1 and 2). Times are Vietnam time (+07:00).
// Windows are 30, 60 and 90 days; a repeat is a later valid order at most N days after the
// first; a window counts only when first order + N days is on or before the data end.

const DATA_END = new Date('2026-06-30T00:00:00+07:00');

const order = (
  buyerKey: string,
  platform: string,
  orderTime: string,
  sku: string | null,
) => ({ buyerKey, platform, orderTime: new Date(orderTime), sku });

// tiktok, January cohort: A (repeat after 15 days), B (repeat after 50 days),
// C (never repeats), E (repeat exactly 30 days after the first order).
// Tiktok, June cohort: D (first order too recent for any window).
// Tiktok, May cohort: H (only the 30-day window is closed).
// Shopee, January cohort: G, same key as A on another platform (never repeats).
// Shopee, February cohort: F (repeat after 1 day).
const SAMPLE = [
  order('a', 'tiktok', '2026-01-05T10:00:00+07:00', 'SKU-1'),
  order('a', 'tiktok', '2026-01-20T10:00:00+07:00', 'SKU-9'),
  order('b', 'tiktok', '2026-01-10T10:00:00+07:00', 'SKU-1'),
  order('b', 'tiktok', '2026-03-01T10:00:00+07:00', 'SKU-9'),
  order('c', 'tiktok', '2026-01-15T10:00:00+07:00', 'SKU-2'),
  order('e', 'tiktok', '2026-01-12T10:00:00+07:00', 'SKU-2'),
  order('e', 'tiktok', '2026-02-11T10:00:00+07:00', 'SKU-9'),
  order('d', 'tiktok', '2026-06-20T10:00:00+07:00', 'SKU-4'),
  order('h', 'tiktok', '2026-05-30T10:00:00+07:00', 'SKU-4'),
  order('a', 'shopee', '2026-01-05T10:00:00+07:00', 'SKU-3'),
  order('f', 'shopee', '2026-02-02T10:00:00+07:00', 'SKU-1'),
  order('f', 'shopee', '2026-02-03T10:00:00+07:00', 'SKU-1'),
];

describe('summarizeCohorts', () => {
  it('should give the 30, 60 and 90 day repeat rates of a platform cohort', () => {
    const { byPlatform } = summarizeCohorts(SAMPLE, DATA_END);
    const january = byPlatform.tiktok.find(row => row.month === '2026-01');

    expect(january?.buyers).toBe(4);
    expect(january?.windows[30]).toEqual({
      eligible: 4,
      repeated: 2,
      rate: 0.5,
    });
    expect(january?.windows[60]).toEqual({
      eligible: 4,
      repeated: 3,
      rate: 0.75,
    });
    expect(january?.windows[90]).toEqual({
      eligible: 4,
      repeated: 3,
      rate: 0.75,
    });
  });

  it('should count a second order exactly 30 days after the first as a repeat', () => {
    const { byPlatform } = summarizeCohorts(
      [
        order('x', 'tiktok', '2026-01-12T10:00:00+07:00', 'SKU-1'),
        order('x', 'tiktok', '2026-02-11T10:00:00+07:00', 'SKU-1'),
      ],
      DATA_END,
    );
    const january = byPlatform.tiktok.find(row => row.month === '2026-01');

    expect(january?.windows[30]).toEqual({ eligible: 1, repeated: 1, rate: 1 });
  });

  it('should leave a window out of the denominator while it is still open', () => {
    const { byPlatform } = summarizeCohorts(SAMPLE, DATA_END);
    const may = byPlatform.tiktok.find(row => row.month === '2026-05');

    expect(may?.windows[30]).toEqual({ eligible: 1, repeated: 0, rate: 0 });
    expect(may?.windows[60]).toEqual({ eligible: 0, repeated: 0, rate: null });
    expect(may?.windows[90]).toEqual({ eligible: 0, repeated: 0, rate: null });
  });

  it('should keep the same buyer key on two platforms as two separate buyers', () => {
    const { byPlatform } = summarizeCohorts(SAMPLE, DATA_END);
    const shopee = byPlatform.shopee.find(row => row.month === '2026-01');

    expect(shopee?.buyers).toBe(1);
    expect(shopee?.windows[30]).toEqual({ eligible: 1, repeated: 0, rate: 0 });
  });

  it('should split the rates by the first product bought', () => {
    const { byProduct } = summarizeCohorts(SAMPLE, DATA_END);
    const sku1January = byProduct.tiktok['SKU-1'].find(
      row => row.month === '2026-01',
    );
    const sku1February = byProduct.shopee['SKU-1'].find(
      row => row.month === '2026-02',
    );

    expect(sku1January?.buyers).toBe(2);
    expect(sku1January?.windows[30]).toEqual({
      eligible: 2,
      repeated: 1,
      rate: 0.5,
    });
    expect(sku1January?.windows[60]).toEqual({
      eligible: 2,
      repeated: 2,
      rate: 1,
    });
    expect(sku1February?.windows[90]).toEqual({
      eligible: 1,
      repeated: 1,
      rate: 1,
    });
  });

  it('should group a buyer with no product under the unknown product', () => {
    const { byProduct } = summarizeCohorts(
      [order('n', 'tiktok', '2026-01-03T10:00:00+07:00', null)],
      DATA_END,
    );

    expect(byProduct.tiktok.unknown[0]?.buyers).toBe(1);
  });

  it('should mark a cohort with fewer than 20 buyers as little data', () => {
    const buyers = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        order(`k${index}`, 'tiktok', '2026-01-03T10:00:00+07:00', 'SKU-1'),
      );

    const nineteen = summarizeCohorts(buyers(19), DATA_END).byPlatform
      .tiktok[0];
    const twenty = summarizeCohorts(buyers(20), DATA_END).byPlatform.tiktok[0];

    expect(nineteen?.littleData).toBe(true);
    expect(twenty?.littleData).toBe(false);
  });
});
