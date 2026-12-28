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
  user,
} from '../database/tables';
import {
  CustomerCohortForbiddenError,
  loadCustomerCohort,
} from '../customer-cohort';

// The customer cohort read (T-150, spec m4-customers Q-CUS-3, Q-CUS-4). Fake data only.
// Expected numbers are worked out by hand from the dates below.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000a2';
const SHOP_B = '00000000-0000-4000-8000-0000000000b1';
const months = { from: '2026-01', to: '2026-06' };
const scopeSales = { businessId: 'biz-a', userId: 'user-sales' };
const scopeNone = { businessId: 'biz-a', userId: 'user-none' };

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

type OrderSeed = {
  shopId: string;
  businessId?: string;
  platformOrderId: string;
  orderTime: string;
  outcome: string;
  buyerKey: string | null;
  sku: string;
};

const addOrder = async (seed: OrderSeed) => {
  const businessId = seed.businessId ?? 'biz-a';
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId,
      shopId: seed.shopId,
      platformOrderId: seed.platformOrderId,
      orderTime: new Date(seed.orderTime),
      status: seed.outcome === 'valid' ? 'completed' : 'cancelled',
      outcome: seed.outcome,
      buyerKey: seed.buyerKey,
      sourceCode: 'import_file',
    })
    .returning();
  await testDb.db.insert(orderLine).values({
    businessId,
    salesOrderId: row.id,
    lineNo: 1,
    sku: seed.sku,
    quantity: 1,
    unitPrice: 100_000,
    sourceCode: 'import_file',
  });
};

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line cascade;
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
    {
      id: SHOP_B,
      businessId: 'biz-b',
      name: 'Shop B',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
  ]);
  await testDb.db.insert(user).values([
    { id: 'user-sales', name: 'Sales User', email: 'sales@example.com' },
    { id: 'user-none', name: 'No Grant', email: 'none@example.com' },
  ]);
  await testDb.db.insert(member).values([
    {
      id: 'member-sales',
      organizationId: 'biz-a',
      userId: 'user-sales',
      role: 'user',
    },
    {
      id: 'member-none',
      organizationId: 'biz-a',
      userId: 'user-none',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-sales',
    moduleCode: 'sales',
    levelCode: 'view',
  });

  const seeds: OrderSeed[] = [
    // ka: first valid order Jan 5, a cancelled order Jan 6 (excluded), valid again Jan 20.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-1',
      orderTime: '2026-01-05T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'ka',
      sku: 'FAKE-SKU-1',
    },
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-2',
      orderTime: '2026-01-06T10:00:00+07:00',
      outcome: 'buyer_cancel',
      buyerKey: 'ka',
      sku: 'FAKE-SKU-1',
    },
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-3',
      orderTime: '2026-01-20T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'ka',
      sku: 'FAKE-SKU-1',
    },
    // kb: valid Jan 10, then a return on Jan 15 (excluded): no repeat.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-4',
      orderTime: '2026-01-10T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kb',
      sku: 'FAKE-SKU-2',
    },
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-5',
      orderTime: '2026-01-15T10:00:00+07:00',
      outcome: 'return_refund',
      buyerKey: 'kb',
      sku: 'FAKE-SKU-2',
    },
    // kd: only an excluded order, so not a buyer at all.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-6',
      orderTime: '2026-01-12T10:00:00+07:00',
      outcome: 'buyer_cancel',
      buyerKey: 'kd',
      sku: 'FAKE-SKU-2',
    },
    // Valid order with no buyer key (imported before buyerkey): not counted.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-7',
      orderTime: '2026-01-08T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: null,
      sku: 'FAKE-SKU-1',
    },
    // kh: first valid order in December 2025, before the selected months (history is read).
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-8',
      orderTime: '2025-12-20T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kh',
      sku: 'FAKE-SKU-1',
    },
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-9',
      orderTime: '2026-01-10T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kh',
      sku: 'FAKE-SKU-1',
    },
    // kz: June 30 sets the data end, so the January windows are closed.
    {
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-10',
      orderTime: '2026-06-30T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kz',
      sku: 'FAKE-SKU-3',
    },
    // ks: a Shopee buyer in January, so the platform filter has something to hide.
    {
      shopId: SHOP_SHOPEE,
      platformOrderId: 'A-11',
      orderTime: '2026-01-07T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'ks',
      sku: 'FAKE-SKU-1',
    },
    // Business B: its own buyer must never be counted in Business A.
    {
      shopId: SHOP_B,
      businessId: 'biz-b',
      platformOrderId: 'B-1',
      orderTime: '2026-01-03T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kx',
      sku: 'FAKE-SKU-1',
    },
  ];
  for (const seed of seeds) await addOrder(seed);
});

describe('loadCustomerCohort', () => {
  it('should refuse a User without the Sales grant with CustomerCohortForbiddenError', async () => {
    await expect(
      loadCustomerCohort(testDb.db, scopeNone, months),
    ).rejects.toBeInstanceOf(CustomerCohortForbiddenError);
  });

  it('should count only valid keyed orders of its own Business, with the first valid order as the cohort', async () => {
    const page = await loadCustomerCohort(testDb.db, scopeSales, months);
    const january = page.summary.byPlatform.tiktok_shop.find(
      row => row.month === '2026-01',
    );

    // ka and kb only: kd has no valid order, the unkeyed order is ignored, kx is Business B.
    // kh's first valid order is in December 2025, so it is not a January buyer.
    expect(january?.buyers).toBe(2);
    expect(january?.windows[30]).toEqual({
      eligible: 2,
      repeated: 1,
      rate: 0.5,
    });
  });

  it('should keep only the selected cohort months, and tell the first month that has keys', async () => {
    const page = await loadCustomerCohort(testDb.db, scopeSales, months);
    const rows = page.summary.byPlatform.tiktok_shop.map(row => row.month);

    expect(rows).toEqual(['2026-01', '2026-06']);
    expect(page.keysFrom).toBe('2025-12');
  });
  it('should not let a cancelled or returned order move the first key month back', async () => {
    // kv: a cancelled order on Oct 5, 2025, before the first valid key (Dec 20, 2025).
    // Only valid orders count (Q-CUS-4), so keysFrom stays 2025-12.
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-KV-1',
      orderTime: '2025-10-05T10:00:00+07:00',
      outcome: 'buyer_cancel',
      buyerKey: 'kv',
      sku: 'FAKE-SKU-1',
    });

    const page = await loadCustomerCohort(testDb.db, scopeSales, months);

    expect(page.keysFrom).toBe('2025-12');
  });

  it('should not let a cancelled or returned order move the data end forward', async () => {
    // kw: a cancelled order on Aug 15, 2026, after the valid data end of Jun 30, 2026.
    // The data end comes from valid orders only, so it stays Jun 30.
    // kz's first valid order is Jun 30, so its 30-day window closes Jul 30 and is not closed
    // by Jun 30: June has 1 buyer and 0 eligible at 30 days, with no rate.
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-KW-1',
      orderTime: '2026-08-15T10:00:00+07:00',
      outcome: 'buyer_cancel',
      buyerKey: 'kw',
      sku: 'FAKE-SKU-1',
    });

    const page = await loadCustomerCohort(testDb.db, scopeSales, months);
    const june = page.summary.byPlatform.tiktok_shop.find(
      row => row.month === '2026-06',
    );

    expect(june?.buyers).toBe(1);
    expect(june?.windows[30]).toEqual({
      eligible: 0,
      repeated: 0,
      rate: null,
    });
  });

  it('should take the SKU of the lowest line number as the first product', async () => {
    const [order] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'A-LINES',
        orderTime: new Date('2026-03-02T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'kq',
        sourceCode: 'import_file',
      })
      .returning();
    await testDb.db.insert(orderLine).values([
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 2,
        sku: 'LATER-SKU',
        quantity: 1,
        unitPrice: 100_000,
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 1,
        sku: 'FIRST-SKU',
        quantity: 1,
        unitPrice: 100_000,
        sourceCode: 'import_file',
      },
    ]);

    const page = await loadCustomerCohort(testDb.db, scopeSales, {
      from: '2026-03',
      to: '2026-03',
    });

    expect(page.summary.byProduct.tiktok_shop['FIRST-SKU']?.[0]?.buyers).toBe(
      1,
    );
    expect(page.summary.byProduct.tiktok_shop['LATER-SKU']).toBeUndefined();
  });

  it('should count only the chosen platform when the platform filter is set', async () => {
    const page = await loadCustomerCohort(testDb.db, scopeSales, months, {
      platform: 'shopee',
    });

    expect(page.summary.byPlatform.tiktok_shop).toBeUndefined();
    expect(
      page.summary.byPlatform.shopee.find(row => row.month === '2026-01')
        ?.buyers,
    ).toBe(1);
    expect(page.keysFrom).toBe('2025-12');
  });

  it('should count only the chosen shop when the shop filter is set, with its first order and first product', async () => {
    // kp: Shopee on Mar 2 (SKU-1), then TikTok on Mar 10 (SKU-2) and Mar 20 (SKU-2).
    // kr: Shopee on Mar 4 (SKU-1), then TikTok on Mar 25 (SKU-3) only.
    // Only TikTok counts: kp's first order is Mar 10 and it repeats on Mar 20 (10 days later);
    // kr's first order is Mar 25 and it never repeats. Both are closed by the data end (Jun 30).
    await addOrder({
      shopId: SHOP_SHOPEE,
      platformOrderId: 'S-KP-1',
      orderTime: '2026-03-02T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kp',
      sku: 'FAKE-SKU-1',
    });
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-KP-2',
      orderTime: '2026-03-10T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kp',
      sku: 'FAKE-SKU-2',
    });
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-KP-3',
      orderTime: '2026-03-20T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kp',
      sku: 'FAKE-SKU-2',
    });
    await addOrder({
      shopId: SHOP_SHOPEE,
      platformOrderId: 'S-KR-1',
      orderTime: '2026-03-04T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kr',
      sku: 'FAKE-SKU-1',
    });
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-KR-2',
      orderTime: '2026-03-25T10:00:00+07:00',
      outcome: 'valid',
      buyerKey: 'kr',
      sku: 'FAKE-SKU-3',
    });

    const page = await loadCustomerCohort(
      testDb.db,
      scopeSales,
      { from: '2026-03', to: '2026-03' },
      { shop: SHOP_TIKTOK },
    );

    expect(page.summary.byPlatform.shopee).toBeUndefined();
    const march = page.summary.byPlatform.tiktok_shop;
    expect(march).toHaveLength(1);
    expect(march[0]?.buyers).toBe(2);
    expect(march[0]?.windows[30]).toEqual({
      eligible: 2,
      repeated: 1,
      rate: 0.5,
    });
    expect(page.summary.byProduct.tiktok_shop['FAKE-SKU-2']?.[0]?.buyers).toBe(
      1,
    );
    expect(page.summary.byProduct.tiktok_shop['FAKE-SKU-3']?.[0]?.buyers).toBe(
      1,
    );
    expect(page.summary.byProduct.tiktok_shop['FAKE-SKU-1']).toBeUndefined();
  });
});
