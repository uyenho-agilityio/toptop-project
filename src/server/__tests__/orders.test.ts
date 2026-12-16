// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';
import {
  loadFilterShops,
  loadOrderRecords,
  loadOverviewComparison,
} from '../orders';

// The Overview's Orders and Revenue cards read `sales_order` through the engine
// (spec m2-shops-connections Q-FLT-3, m2-import-entry). Tenant isolation, the
// Vietnam day of an order, inactive shops and the shop filter are proven here.

let testDb: TestDb;

const scopeA = { businessId: 'biz-a', userId: 'user-a' };

const SHOP_A1 = '00000000-0000-4000-8000-00000000000a';
const SHOP_A2 = '00000000-0000-4000-8000-00000000000b';
const SHOP_A_OFF = '00000000-0000-4000-8000-00000000000c';
const SHOP_B1 = '00000000-0000-4000-8000-0000000000b1';

const range = { from: '2026-11-23', to: '2026-11-23' };
const previous = { from: '2026-11-22', to: '2026-11-22' };

type OrderSeed = {
  businessId: string;
  shopId: string;
  platformOrderId: string;
  orderTime: string;
  status: 'to_ship' | 'shipping' | 'completed' | 'cancelled' | 'returned';
  quantity: number;
  unitPrice: number;
  discount?: number;
};

const insertOrder = async (seed: OrderSeed) => {
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      outcome: 'valid',
      businessId: seed.businessId,
      shopId: seed.shopId,
      platformOrderId: seed.platformOrderId,
      orderTime: new Date(seed.orderTime),
      status: seed.status,
      sourceCode: 'manual_entry',
    })
    .returning();
  await testDb.db.insert(orderLine).values({
    businessId: seed.businessId,
    salesOrderId: row.id,
    lineNo: 1,
    sku: 'SKU-1',
    quantity: seed.quantity,
    unitPrice: seed.unitPrice,
    discount: seed.discount ?? 0,
    sourceCode: 'manual_entry',
  });
};

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate order_line, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(shop).values([
    {
      id: SHOP_A1,
      businessId: 'biz-a',
      name: 'A1',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_A2,
      businessId: 'biz-a',
      name: 'A2',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_A_OFF,
      businessId: 'biz-a',
      name: 'Off',
      platformCode: 'shopee',
      status: 'inactive',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_B1,
      businessId: 'biz-b',
      name: 'B1',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
  ]);
});

describe('loadFilterShops', () => {
  it('should list only the active shops of the Business', async () => {
    const shops = await loadFilterShops(testDb.db, scopeA);

    const ids = shops.map(item => item.id);
    expect(ids).toContain(SHOP_A1);
    expect(ids).toContain(SHOP_A2);
    expect(ids).not.toContain(SHOP_A_OFF);
    expect(ids).not.toContain(SHOP_B1);
    expect(shops.find(item => item.id === SHOP_A2)?.platform).toBe('shopee');
  });
});

describe('loadOrderRecords', () => {
  it('should read the orders of the chosen shops in the range, as Vietnam days', async () => {
    // 00:30 on Nov 23 in Vietnam, and 23:59 on Nov 23 in Vietnam.
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'x1',
      orderTime: '2026-11-22T17:30:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 100_000,
    });
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'x2',
      orderTime: '2026-11-23T16:59:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 50_000,
    });
    // 00:00 on Nov 24 in Vietnam: the next day.
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'x3',
      orderTime: '2026-11-23T17:00:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 10_000,
    });

    const orders = await loadOrderRecords(testDb.db, scopeA, {
      from: '2026-11-22',
      to: '2026-11-23',
      shopIds: [SHOP_A1],
    });

    // Row order is not part of the contract, so compare the sorted pairs.
    const pairs = orders
      .map(order => ({ date: order.date, lines: order.lines }))
      .sort((a, b) => a.lines[0].price - b.lines[0].price)
      .map(({ date, lines }) => [date, lines]);
    expect(pairs).toEqual([
      ['2026-11-23', [{ quantity: 1, price: 50_000, discount: 0 }]],
      ['2026-11-23', [{ quantity: 1, price: 100_000, discount: 0 }]],
    ]);
  });

  it('should never read another shop of the Business', async () => {
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A2,
      platformOrderId: 'y1',
      orderTime: '2026-11-23T03:00:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 70_000,
    });

    const orders = await loadOrderRecords(testDb.db, scopeA, {
      ...range,
      shopIds: [SHOP_A1],
    });

    expect(orders).toEqual([]);
  });

  it('should never read another Business, even with its shop id', async () => {
    await insertOrder({
      businessId: 'biz-b',
      shopId: SHOP_B1,
      platformOrderId: 'b1',
      orderTime: '2026-11-23T03:00:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 999_000,
    });

    const orders = await loadOrderRecords(testDb.db, scopeA, {
      ...range,
      shopIds: [SHOP_B1],
    });

    expect(orders).toEqual([]);
  });

  it('should still go through withBusiness when no shop is chosen, so a non-member is refused', async () => {
    await expect(
      loadOrderRecords(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-b' },
        { ...range, shopIds: [] },
      ),
    ).rejects.toThrow('not a member');
  });

  it('should still reject a call with no Business scope when no shop is chosen', async () => {
    await expect(
      loadOrderRecords(
        testDb.db,
        { businessId: '', userId: 'user-a' },
        { ...range, shopIds: [] },
      ),
    ).rejects.toThrow('Tenant query rejected');
  });

  it('should read nothing when no shop is chosen', async () => {
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'z1',
      orderTime: '2026-11-23T03:00:00Z',
      status: 'completed',
      quantity: 1,
      unitPrice: 1,
    });

    expect(
      await loadOrderRecords(testDb.db, scopeA, { ...range, shopIds: [] }),
    ).toEqual([]);
  });
});

describe('loadOverviewComparison', () => {
  it('should count cancelled orders but leave them out of net revenue (Q-ENG-4)', async () => {
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'c1',
      orderTime: '2026-11-23T03:00:00Z',
      status: 'completed',
      quantity: 2,
      unitPrice: 100_000,
      discount: 10_000,
    });
    await insertOrder({
      businessId: 'biz-a',
      shopId: SHOP_A1,
      platformOrderId: 'c2',
      orderTime: '2026-11-23T04:00:00Z',
      status: 'cancelled',
      quantity: 1,
      unitPrice: 500_000,
    });

    const comparison = await loadOverviewComparison(testDb.db, scopeA, {
      current: range,
      previous,
      shopIds: [SHOP_A1],
    });

    expect(comparison.orderCount.current).toBe(2);
    expect(comparison.netRevenue.current).toBe(190_000);
  });

  it('should give 0 for a range with no orders in a chosen shop', async () => {
    const comparison = await loadOverviewComparison(testDb.db, scopeA, {
      current: range,
      previous,
      shopIds: [SHOP_A1],
    });

    expect(comparison.orderCount.current).toBe(0);
    expect(comparison.netRevenue.current).toBe(0);
  });

  it('should show orders and revenue as not entered when no shop is chosen', async () => {
    const comparison = await loadOverviewComparison(testDb.db, scopeA, {
      current: range,
      previous,
      shopIds: [],
    });

    expect(comparison.orderCount.current).toEqual({
      value: null,
      reason: 'notEntered',
    });
    expect(comparison.netRevenue.current).toEqual({
      value: null,
      reason: 'notEntered',
    });
    expect(comparison.cost.current).toEqual({
      value: null,
      reason: 'notEntered',
    });
    expect(comparison.profit.current).toEqual({
      value: null,
      reason: 'notEntered',
    });
  });
});
