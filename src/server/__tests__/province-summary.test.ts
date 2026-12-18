// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  settlementLine,
  memberPermission,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import {
  loadProvinceSummary,
  ProvinceSummaryForbiddenError,
} from '../province-summary';

// The province page reads TikTok Shop orders of one period, for one Business, with the
// Sales grant (T-140, spec m4-sales.md Q-SAL-6, Q-OUT-5). Proven here with two Businesses,
// a Shopee shop and an order outside the period.

let testDb: TestDb;
const range = { from: '2026-11-01', to: '2026-11-30' };

const SHOP_A1 = '00000000-0000-4000-8000-00000000000a'; // tiktok_shop, Business A
const SHOP_A2 = '00000000-0000-4000-8000-00000000000b'; // shopee, Business A
const SHOP_B1 = '00000000-0000-4000-8000-0000000000b1'; // tiktok_shop, Business B

type OrderSeed = {
  businessId?: string;
  shopId: string;
  platformOrderId: string;
  orderTime: string;
  province: string;
  outcome: 'valid' | 'failed_delivery';
};

const insertOrders = async (seeds: OrderSeed[]) => {
  await testDb.db.insert(salesOrder).values(
    seeds.map(seed => ({
      businessId: seed.businessId ?? 'biz-a',
      shopId: seed.shopId,
      platformOrderId: seed.platformOrderId,
      orderTime: new Date(seed.orderTime),
      status: seed.outcome === 'valid' ? 'completed' : 'cancelled',
      outcome: seed.outcome,
      recipientProvince: seed.province,
      paymentMethod: 'cod',
      sourceCode: 'import_file',
    })),
  );
};

const many = (count: number, base: Omit<OrderSeed, 'platformOrderId'>) =>
  Array.from({ length: count }, (_, index) => ({
    ...base,
    platformOrderId: `${base.shopId}-${base.province}-${base.outcome}-${index}-${base.orderTime}`,
  }));

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, settlement_line cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(shop).values([
    {
      id: SHOP_A1,
      businessId: 'biz-a',
      name: 'Shop TikTok',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_A2,
      businessId: 'biz-a',
      name: 'Shop Shopee',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_B1,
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

  const inPeriod = '2026-11-10T10:00:00+07:00';
  await insertOrders([
    ...many(5, {
      shopId: SHOP_A1,
      orderTime: inPeriod,
      province: 'Hà Nội',
      outcome: 'failed_delivery',
    }),
    ...many(15, {
      shopId: SHOP_A1,
      orderTime: inPeriod,
      province: 'Hà Nội',
      outcome: 'valid',
    }),
    // Shopee: not in scope (Q-OUT-5).
    ...many(20, {
      shopId: SHOP_A2,
      orderTime: inPeriod,
      province: 'Hà Nội',
      outcome: 'failed_delivery',
    }),
    // Another Business: never read.
    ...many(20, {
      businessId: 'biz-b',
      shopId: SHOP_B1,
      orderTime: inPeriod,
      province: 'Hà Nội',
      outcome: 'failed_delivery',
    }),
    // Outside the period.
    ...many(3, {
      shopId: SHOP_A1,
      orderTime: '2026-10-15T10:00:00+07:00',
      province: 'Hà Nội',
      outcome: 'failed_delivery',
    }),
  ]);
});

describe('loadProvinceSummary', () => {
  it('should count only the TikTok Shop orders of the period for the Business', async () => {
    const rows = await loadProvinceSummary(
      testDb.db,
      { businessId: 'biz-a', userId: 'user-sales' },
      range,
      'all',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      province: 'Hà Nội',
      orders: 20,
      rank: 1,
      littleData: false,
    });
    expect(rows[0].failedDeliveryRate).toBeCloseTo(0.25);
  });

  it('should take the return cost from the settled rows of the order', async () => {
    const inPeriod = '2026-11-12T10:00:00+07:00';
    const failed = many(2, {
      shopId: SHOP_A1,
      orderTime: inPeriod,
      province: 'Lâm Đồng',
      outcome: 'failed_delivery',
    });
    await insertOrders([
      ...failed,
      ...many(18, {
        shopId: SHOP_A1,
        orderTime: inPeriod,
        province: 'Lâm Đồng',
        outcome: 'valid',
      }),
    ]);
    const [first, second] = failed.map(seed => seed.platformOrderId);
    await testDb.db.insert(settlementLine).values([
      {
        businessId: 'biz-a',
        shopId: SHOP_A1,
        settledDate: '2026-11-20',
        platformOrderId: first,
        netAmount: 0,
        sourceCode: 'import_file',
        raw: { 'Tổng số tiền quyết toán': '-30000' },
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_A1,
        settledDate: '2026-11-21',
        platformOrderId: second,
        netAmount: 0,
        sourceCode: 'import_file',
        raw: { 'Tổng số tiền quyết toán': '-25000' },
      },
    ]);

    const rows = await loadProvinceSummary(
      testDb.db,
      { businessId: 'biz-a', userId: 'user-sales' },
      range,
      'all',
    );
    const lamDong = rows.find(row => row.province === 'Lâm Đồng');
    expect(lamDong?.returnCost).toBe(-55_000);
    expect(lamDong?.returnCostMissingOrders).toBe(0);
  });

  it('should refuse a User without the Sales grant with ProvinceSummaryForbiddenError', async () => {
    await expect(
      loadProvinceSummary(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-none' },
        range,
        'all',
      ),
    ).rejects.toBeInstanceOf(ProvinceSummaryForbiddenError);
  });
});
