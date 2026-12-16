// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { orderListSearchSchema, type OrderListSearch } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';
import { loadOrderListRows } from '../order-list';

// The order list reads `sales_order` with its lines (T-54, spec m4-sales.md, Q-SAL-10).
// Tenant isolation, search, filters, sort, server paging and the source flag are
// proven here; expected values are worked out by hand.

let testDb: TestDb;
const scopeA = { businessId: 'biz-a', userId: 'user-a' };

const SHOP_A1 = '00000000-0000-4000-8000-00000000000a'; // tiktok_shop
const SHOP_A2 = '00000000-0000-4000-8000-00000000000b'; // shopee
const SHOP_B1 = '00000000-0000-4000-8000-0000000000b1'; // another Business

type LineSeed = {
  businessId?: string;
  shopId: string;
  platformOrderId: string;
  orderTime: string;
  status: 'to_ship' | 'shipping' | 'completed' | 'cancelled' | 'returned';
  outcome?: 'valid' | 'buyer_cancel' | 'return_refund';
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  sourceCode?: 'manual_entry' | 'import_file';
};

const insertOrder = async (seed: LineSeed) => {
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: seed.businessId ?? 'biz-a',
      shopId: seed.shopId,
      platformOrderId: seed.platformOrderId,
      orderTime: new Date(seed.orderTime),
      status: seed.status,
      outcome: seed.outcome ?? 'valid',
      sourceCode: seed.sourceCode ?? 'manual_entry',
    })
    .returning();
  await testDb.db.insert(orderLine).values({
    businessId: seed.businessId ?? 'biz-a',
    salesOrderId: row.id,
    lineNo: 1,
    sku: seed.sku,
    productName: seed.productName,
    quantity: seed.quantity,
    unitPrice: seed.unitPrice,
    discount: seed.discount ?? 0,
    sourceCode: seed.sourceCode ?? 'manual_entry',
  });
};

const query = (input: Record<string, string> = {}): OrderListSearch =>
  orderListSearchSchema.parse(input);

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
  await insertOrder({
    shopId: SHOP_A1,
    platformOrderId: 'ORD-100',
    orderTime: '2026-11-23T03:00:00+07:00',
    status: 'completed',
    sku: 'SKU-RED',
    productName: 'Red mug',
    quantity: 2,
    unitPrice: 150_000,
    discount: 20_000,
  });
  await insertOrder({
    shopId: SHOP_A2,
    platformOrderId: 'ORD-200',
    orderTime: '2026-11-24T09:00:00+07:00',
    status: 'cancelled',
    outcome: 'buyer_cancel',
    sku: 'SKU-BLUE',
    productName: 'Blue bowl',
    quantity: 1,
    unitPrice: 90_000,
    sourceCode: 'import_file',
  });
  await insertOrder({
    businessId: 'biz-b',
    shopId: SHOP_B1,
    platformOrderId: 'ORD-999',
    orderTime: '2026-11-23T10:00:00+07:00',
    status: 'completed',
    sku: 'SKU-RED',
    productName: 'Red mug',
    quantity: 5,
    unitPrice: 10_000,
  });
});

describe('loadOrderListRows', () => {
  it('should list only the orders of the Business and never another one', async () => {
    const page = await loadOrderListRows(testDb.db, scopeA, query());
    expect(page.total).toBe(2);
    expect(page.rows.map(row => row.platformOrderId)).not.toContain('ORD-999');
  });

  it('should give each row its line, shop, platform and value (quantity x price - discount)', async () => {
    const page = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ q: 'ORD-100' }),
    );
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]).toMatchObject({
      platformOrderId: 'ORD-100',
      platform: 'tiktok_shop',
      shopName: 'Shop TikTok',
      sku: 'SKU-RED',
      productName: 'Red mug',
      quantity: 2,
      price: 150_000,
      discount: 20_000,
      value: 280_000,
      status: 'completed',
      outcome: 'valid',
      source: 'manual',
    });
  });

  it('should search by order ID, SKU and product name', async () => {
    const byOrder = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ q: 'ORD-200' }),
    );
    expect(byOrder.rows.map(row => row.platformOrderId)).toEqual(['ORD-200']);
    const bySku = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ q: 'blue' }),
    );
    expect(bySku.rows.map(row => row.sku)).toEqual(['SKU-BLUE']);
    const byName = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ q: 'Red mug' }),
    );
    expect(byName.rows.map(row => row.platformOrderId)).toEqual(['ORD-100']);
  });

  it('should filter by platform, shop, status and outcome', async () => {
    const byPlatform = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ platform: 'shopee' }),
    );
    expect(byPlatform.rows.map(row => row.platformOrderId)).toEqual([
      'ORD-200',
    ]);
    const byShop = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ shop: SHOP_A1 }),
    );
    expect(byShop.rows.map(row => row.platformOrderId)).toEqual(['ORD-100']);
    const byStatus = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ status: 'cancelled' }),
    );
    expect(byStatus.rows.map(row => row.platformOrderId)).toEqual(['ORD-200']);
    const byOutcome = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ outcome: 'buyer_cancel' }),
    );
    expect(byOutcome.rows.map(row => row.platformOrderId)).toEqual(['ORD-200']);
  });

  it('should filter by the Vietnam day of the order', async () => {
    const page = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ from: '2026-11-24', to: '2026-11-24' }),
    );
    expect(page.rows.map(row => row.platformOrderId)).toEqual(['ORD-200']);
  });

  it('should sort by value in both directions, and by date newest first by default', async () => {
    const byValueAsc = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ sort: 'value', dir: 'asc' }),
    );
    expect(byValueAsc.rows.map(row => row.value)).toEqual([90_000, 280_000]);
    const byValueDesc = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ sort: 'value', dir: 'desc' }),
    );
    expect(byValueDesc.rows.map(row => row.value)).toEqual([280_000, 90_000]);
    const byDefault = await loadOrderListRows(testDb.db, scopeA, query());
    expect(byDefault.rows.map(row => row.platformOrderId)).toEqual([
      'ORD-200',
      'ORD-100',
    ]);
  });

  it('should slice one page on the server and report the total', async () => {
    // 20 more orders on top of the 2 seeded above: 22 lines in all, so page 2 has 2 rows.
    for (let index = 1; index <= 20; index += 1) {
      await insertOrder({
        shopId: SHOP_A1,
        platformOrderId: `ORD-3${String(index).padStart(2, '0')}`,
        orderTime: `2026-10-${String(index).padStart(2, '0')}T08:00:00+07:00`,
        status: 'to_ship',
        sku: `SKU-${index}`,
        productName: `Item ${index}`,
        quantity: 1,
        unitPrice: 10_000,
      });
    }
    const second = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ page: '2' }),
    );
    expect(second.total).toBe(22);
    expect(second.page).toBe(2);
    expect(second.pageSize).toBe(20);
    expect(second.rows).toHaveLength(2);
  });

  it('should mark an order from a file as file and a hand-entered one as manual', async () => {
    const page = await loadOrderListRows(
      testDb.db,
      scopeA,
      query({ q: 'ORD-200' }),
    );
    expect(page.rows[0].source).toBe('file');
  });
});
