// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  memberPermission,
  orderLine,
  salesOrder,
  shop,
  threshold,
  user,
} from '../database/tables';
import { loadCustomerRfm } from '../customer-rfm';

// The RFM and CLV read (T-151, spec m4-customers Q-CUS-5, Q-CUS-6, design rounds 1 to 3).
// Fake data only. Expected numbers are worked out by hand from the dates and values below.
// Each order is one line of 1 x 100,000, so an order is worth 100,000.
// The period ends on 2026-06-30. Recency = days from the last valid order to the period end.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000f1';
const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000f2';
const scope = { businessId: 'biz-a', userId: 'user-sales' };
const period = { to: '2026-06-30' };

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

type OrderSeed = {
  shopId: string;
  platformOrderId: string;
  orderTime: string;
  outcome: string;
  buyerKey: string | null;
};

const seedOrders = async (seeds: OrderSeed[]) => {
  const rows = await testDb.db
    .insert(salesOrder)
    .values(
      seeds.map(seed => ({
        businessId: 'biz-a',
        shopId: seed.shopId,
        platformOrderId: seed.platformOrderId,
        orderTime: new Date(seed.orderTime),
        status: seed.outcome === 'valid' ? 'completed' : 'cancelled',
        outcome: seed.outcome,
        buyerKey: seed.buyerKey,
        sourceCode: 'import_file',
      })),
    )
    .returning();
  await testDb.db.insert(orderLine).values(
    rows.map(row => ({
      businessId: 'biz-a',
      salesOrderId: row.id,
      lineNo: 1,
      sku: 'FAKE-SKU-1',
      quantity: 1,
      unitPrice: 100_000,
      discount: 0,
      sourceCode: 'import_file',
    })),
  );
};

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line, threshold cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(shop).values([
    {
      id: SHOP_TIKTOK,
      businessId: 'biz-a',
      name: 'Shop TikTok',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_SHOPEE,
      businessId: 'biz-a',
      name: 'Shop Shopee',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    },
  ]);
  await testDb.db.insert(user).values({
    id: 'user-sales',
    name: 'Sales User',
    email: 'sales@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-sales',
    organizationId: 'biz-a',
    userId: 'user-sales',
    role: 'user',
  });
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-sales',
    moduleCode: 'sales',
    levelCode: 'view',
  });

  const tiktok = (
    buyerKey: string,
    dates: string[],
    extra: Partial<OrderSeed>[] = [],
  ): OrderSeed[] => [
    ...dates.map((day, index) => ({
      shopId: SHOP_TIKTOK,
      platformOrderId: `${buyerKey}-${index}`,
      orderTime: `${day}T00:00:00+07:00`,
      outcome: 'valid',
      buyerKey,
    })),
    ...extra.map((seed, index) => ({
      shopId: SHOP_TIKTOK,
      platformOrderId: `${buyerKey}-x${index}`,
      orderTime: '2026-06-28T00:00:00+07:00',
      outcome: 'buyer_cancel',
      buyerKey,
      ...seed,
    })),
  ];

  await seedOrders([
    // Last valid order 5 days before the period end; 5 valid orders; net revenue 500,000.
    ...tiktok('buyer-key-a', [
      '2026-02-01',
      '2026-03-01',
      '2026-04-01',
      '2026-05-01',
      '2026-06-25',
    ]),
    // 10 days; 4 orders; 400,000.
    ...tiktok('buyer-key-b', [
      '2026-02-01',
      '2026-03-01',
      '2026-04-01',
      '2026-06-20',
    ]),
    // 20 days; 3 orders; 300,000.
    ...tiktok('buyer-key-c', ['2026-03-01', '2026-04-01', '2026-06-10']),
    // 40 days; 2 valid orders and one cancelled order on Jun 28 (not counted); 200,000.
    ...tiktok('buyer-key-d', ['2026-04-01', '2026-05-21'], [{}]),
    // 80 days; 1 order; 100,000. An order after the period end must not count (Jul 2).
    ...tiktok('buyer-key-e', ['2026-04-11']),
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'buyer-key-e-after',
      orderTime: '2026-07-02T00:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'buyer-key-e',
    },
    // A valid TikTok order with no buyer key (not keyed) must not count.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'unkeyed-1',
      orderTime: '2026-06-29T00:00:00+07:00',
      outcome: 'valid',
      buyerKey: null,
    },
    // Shopee: one buyer, one valid order on Jun 1 (29 days before the period end).
    {
      shopId: SHOP_SHOPEE,
      platformOrderId: 'shopee-1',
      orderTime: '2026-06-01T00:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'buyer-key-s',
    },
  ]);
  await testDb.actAsApp();
});

describe('loadCustomerRfm', () => {
  it('should put each TikTok Shop buyer in its segment, with the default cut-offs', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const tiktok = page.rfm.find(row => row.platform === 'tiktok_shop');
    // a (5, 5) and b (4, 4) are Champions; c and d are Regular; e (1, 1) is Lost.
    expect(tiktok?.buyers).toBe(5);
    expect(tiktok?.segments.champions.buyers).toBe(2);
    expect(tiktok?.segments.regular.buyers).toBe(2);
    expect(tiktok?.segments.lost.buyers).toBe(1);
    expect(tiktok?.segments.loyal.buyers).toBe(0);
    expect(tiktok?.segments.atRisk.buyers).toBe(0);
  });

  it('should share the net revenue of valid orders only, per segment', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const tiktok = page.rfm.find(row => row.platform === 'tiktok_shop');
    // Total 1,500,000: Champions 900,000 (0.6), Regular 500,000 (1/3), Lost 100,000 (1/15).
    expect(tiktok?.segments.champions.revenueShare).toBeCloseTo(0.6, 6);
    expect(tiktok?.segments.regular.revenueShare).toBeCloseTo(1 / 3, 6);
    expect(tiktok?.segments.lost.revenueShare).toBeCloseTo(1 / 15, 6);
  });

  it('should score each platform on its own buyers and mark it little data', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const shopee = page.rfm.find(row => row.platform === 'shopee');
    // Alone on Shopee, its scores are 1 and 1, so it is Lost.
    expect(shopee?.buyers).toBe(1);
    expect(shopee?.segments.lost.buyers).toBe(1);
    expect(shopee?.littleData).toBe(true);
  });

  it('should read the cut-offs from the Business threshold row when one exists', async () => {
    // Seeding a threshold row is an Admin setting; seed it as the superuser, then act as the app.
    await testDb.client.exec('reset role');
    await testDb.db.insert(threshold).values({
      businessId: 'biz-a',
      rfmChampionRecency: 5,
    });
    await testDb.actAsApp();
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const tiktok = page.rfm.find(row => row.platform === 'tiktok_shop');
    // With Champions at recency 5, only a stays Champion; b (4, 4) becomes Loyal.
    expect(tiktok?.segments.champions.buyers).toBe(1);
    expect(tiktok?.segments.loyal.buyers).toBe(1);
  });

  it('should count orders up to the period end only', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const clv = page.clv.find(row => row.platform === 'tiktok_shop');
    expect(clv?.estimate.available).toBe(true);
    if (!clv?.estimate.available) return;
    // 15 valid orders; the Jul 2 order and the unkeyed order are not counted.
    expect(clv.estimate.inputs.ordersPerBuyerPerYear).toBeCloseTo(
      (3 * 365) / 149,
      6,
    );
  });

  it('should estimate the CLV per platform with its inputs', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const clv = page.clv.find(row => row.platform === 'tiktok_shop');
    expect(clv?.estimate.available).toBe(true);
    if (!clv?.estimate.available) return;
    // Average order 100,000; keyed span Feb 1 to Jun 30 = 149 days; buyers 5.
    // Repeat buyers' lifetimes: 144, 139, 101 and 50 days, average 108.5.
    // CLV = 100,000 x (3 x 365 / 149) x (108.5 / 365) = 100,000 x 3 x 108.5 / 149.
    expect(clv.estimate.value).toBeCloseTo(218456.3758, 2);
    expect(clv.estimate.inputs.averageOrderValue).toBe(100_000);
    expect(clv.estimate.inputs.buyers).toBe(5);
    expect(clv.estimate.inputs.keyedDays).toBe(149);
  });

  it('should show the CLV as not available yet under 90 keyed days', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    const shopee = page.clv.find(row => row.platform === 'shopee');
    // Shopee's first valid order is Jun 1: 29 keyed days.
    expect(shopee?.estimate).toEqual({
      available: false,
      reason: 'short-history',
      keyedDays: 29,
    });
  });

  it('should filter by platform, as the cohort does', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period, {
      platform: 'shopee',
    });
    expect(page.rfm.map(row => row.platform)).toEqual(['shopee']);
  });

  it('should filter by shop, so only the chosen shop buyers are scored', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period, {
      shop: SHOP_SHOPEE,
    });
    // Only the Shopee buyer remains; the five TikTok Shop buyers are left out.
    expect(page.rfm.map(row => row.platform)).toEqual(['shopee']);
    expect(page.rfm[0].buyers).toBe(1);
  });

  it('should never return a buyer key', async () => {
    const page = await loadCustomerRfm(testDb.db, scope, period);
    expect(JSON.stringify(page)).not.toContain('buyer-key');
  });
});
