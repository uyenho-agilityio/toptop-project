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
  loadSalesOverview,
  SalesOverviewForbiddenError,
} from '../sales-overview';

// The Sales overview read (T-48). Fake data only. Expected numbers are worked out by hand.
// Business A has a TikTok Shop shop and a Shopee shop; Business B must never be counted.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000a2';
const SHOP_B = '00000000-0000-4000-8000-0000000000b1';
const range = { from: '2026-11-10', to: '2026-11-16' };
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
  status: string;
  outcome: string;
  cancelledBy?: string;
  lines: { quantity: number; unitPrice: number; discount?: number }[];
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
      status: seed.status,
      outcome: seed.outcome,
      cancelledBy: seed.cancelledBy ?? null,
      sourceCode: 'import_file',
    })
    .returning();
  await testDb.db.insert(orderLine).values(
    seed.lines.map((line, index) => ({
      businessId,
      salesOrderId: row.id,
      lineNo: index + 1,
      sku: `FAKE-SKU-${index + 1}`,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount ?? 0,
      sourceCode: 'import_file',
    })),
  );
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

  const inPeriod = '2026-11-12T10:00:00+07:00';
  await addOrder({
    shopId: SHOP_TIKTOK,
    platformOrderId: 'A-1',
    orderTime: inPeriod,
    status: 'completed',
    outcome: 'valid',
    lines: [{ quantity: 2, unitPrice: 100_000, discount: 10_000 }],
  });
  await addOrder({
    shopId: SHOP_TIKTOK,
    platformOrderId: 'A-2',
    orderTime: inPeriod,
    status: 'cancelled',
    outcome: 'buyer_cancel',
    cancelledBy: 'System',
    lines: [{ quantity: 1, unitPrice: 200_000 }],
  });
  await addOrder({
    shopId: SHOP_SHOPEE,
    platformOrderId: 'A-3',
    orderTime: inPeriod,
    status: 'returned',
    outcome: 'return_refund',
    lines: [{ quantity: 1, unitPrice: 50_000 }],
  });
  await addOrder({
    shopId: SHOP_TIKTOK,
    platformOrderId: 'A-4',
    orderTime: '2026-10-01T10:00:00+07:00',
    status: 'completed',
    outcome: 'valid',
    lines: [{ quantity: 1, unitPrice: 999_000 }],
  });
  await addOrder({
    shopId: SHOP_B,
    businessId: 'biz-b',
    platformOrderId: 'B-1',
    orderTime: inPeriod,
    status: 'completed',
    outcome: 'valid',
    lines: [{ quantity: 1, unitPrice: 777_000 }],
  });
});

describe('loadSalesOverview', () => {
  it('should refuse a User without the Sales grant with SalesOverviewForbiddenError', async () => {
    await expect(
      loadSalesOverview(testDb.db, scopeNone, range, {}),
    ).rejects.toBeInstanceOf(SalesOverviewForbiddenError);
  });

  it('should sum the period of its own Business only, not the other Business or the old order', async () => {
    const summary = await loadSalesOverview(testDb.db, scopeSales, range, {});

    expect(summary.totalOrders).toBe(3);
    expect(summary.grossSales).toBe(190_000 + 200_000 + 50_000);
    expect(summary.cancelledValue).toBe(200_000);
    expect(summary.returnedValue).toBe(50_000);
    expect(summary.netRevenue).toBe(190_000);
    expect(summary.outcomes.buyerCancel).toBe(1);
    expect(summary.outcomes.returnRefund).toBe(1);
  });

  it('should count the needs-attention card for system cancelled orders of the period', async () => {
    const summary = await loadSalesOverview(testDb.db, scopeSales, range, {});

    expect(summary.attention).toEqual({
      systemCancelled: 1,
      claimable: null,
      dueSoon: null,
      reconciliation: null,
    });
  });

  it('should compare the figures with the previous period of the same length', async () => {
    await addOrder({
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-0',
      orderTime: '2026-11-05T10:00:00+07:00',
      status: 'completed',
      outcome: 'valid',
      lines: [{ quantity: 1, unitPrice: 100_000 }],
    });

    const summary = await loadSalesOverview(
      testDb.db,
      scopeSales,
      range,
      {},
      {
        from: '2026-11-03',
        to: '2026-11-09',
      },
    );

    expect(summary.changes.grossSales?.value).toBeCloseTo(3.4);
    expect(summary.changes.grossSales?.direction).toBe('up');
    expect(summary.changes.grossSales?.tone).toBe('good');
    expect(summary.grossSales).toBe(190_000 + 200_000 + 50_000);
  });

  it('should apply the platform filter', async () => {
    const summary = await loadSalesOverview(testDb.db, scopeSales, range, {
      platform: 'shopee',
    });

    expect(summary.totalOrders).toBe(1);
    expect(summary.grossSales).toBe(50_000);
  });

  it('should count only Business B for an Admin of Business B', async () => {
    const summary = await loadSalesOverview(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      range,
      {},
    );

    expect(summary.totalOrders).toBe(1);
    expect(summary.grossSales).toBe(777_000);
  });

  it('should return no orders when a Business A user filters by a Business B shop', async () => {
    const summary = await loadSalesOverview(testDb.db, scopeSales, range, {
      shop: SHOP_B,
    });

    expect(summary.totalOrders).toBe(0);
    expect(summary.grossSales).toBe(0);
  });

  it('should apply the shop filter', async () => {
    const summary = await loadSalesOverview(testDb.db, scopeSales, range, {
      shop: SHOP_TIKTOK,
    });

    expect(summary.totalOrders).toBe(2);
    expect(summary.grossSales).toBe(390_000);
  });
});
