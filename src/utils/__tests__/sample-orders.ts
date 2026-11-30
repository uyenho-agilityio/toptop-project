import type { OrderRecord, OrderStatus } from '@/types';

// A small sample dataset for the metrics engine test (spec Q-ENG-3), generated
// the same way as the Prototype: a seeded random generator, so it never changes.

export const SAMPLE_BUSINESS_ID = 'biz-moc-mac';
export const SAMPLE_SHOP_IDS = ['shop-official', 'shop-gom', 'shop-shopee'];
export const SAMPLE_FIRST_DAY = '2026-11-10';
export const SAMPLE_DAYS = 14;

/** The Prototype's `rng()` (mulberry32). */
const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const PRICES = [45_000, 99_000, 129_000, 159_000, 185_000, 245_000, 520_000];

const addDays = (day: string, count: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** Most orders valid, with enough cancelled, returned and in-progress orders to test each rule. */
const pickStatus = (roll: number): OrderStatus => {
  if (roll < 0.12) return 'cancelled';
  if (roll < 0.22) return 'returned';
  if (roll < 0.34) return 'to_ship';
  if (roll < 0.46) return 'shipping';
  return 'completed';
};

const generate = () => {
  const random = rng(20261123);
  const orders: OrderRecord[] = [];
  for (let day = 0; day < SAMPLE_DAYS; day++) {
    const count = 2 + Math.floor(random() * 5);
    for (let index = 0; index < count; index++) {
      const quantity = 1 + Math.floor(random() * 3);
      const price = PRICES[Math.floor(random() * PRICES.length)];
      const discount = random() < 0.3 ? 10_000 * quantity : 0;
      orders.push({
        id: `order-${orders.length + 1}`,
        businessId: SAMPLE_BUSINESS_ID,
        shopId: SAMPLE_SHOP_IDS[Math.floor(random() * SAMPLE_SHOP_IDS.length)],
        date: addDays(SAMPLE_FIRST_DAY, day),
        status: pickStatus(random()),
        quantity,
        price,
        discount,
      });
    }
  }
  return orders;
};

export const SAMPLE_ORDERS: readonly OrderRecord[] = generate();
