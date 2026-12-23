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
import { loadTopProducts, TopProductsForbiddenError } from '../top-products';

// The top-products lists (T-51). Fake data only. Expected numbers are worked out by hand.
// Valid orders: completed and in-progress (shipping) count; cancelled and returned do not.
//
// TikTok shop (SHOP_TIKTOK):
//   A-1 completed, 2026-11-12: P-1 × 2 at 500,000 (1,000,000); P-2 × 1 at 300,000.
//   A-2 cancelled, 2026-11-12: P-1 × 5 at 500,000 (left out).
//   A-3 returned, 2026-11-13: P-2 × 3 at 300,000 (left out).
//   A-4 shipping, 2026-11-14: P-2 × 1 at 300,000 (counts).
// Shopee shop (SHOP_SHOPEE):
//   S-1 completed, 2026-11-13: P-1 × 1 at 400,000 with a 50,000 discount (350,000).
//
// Rows (shop, SKU): TikTok P-1: revenue 1,000,000, quantity 2.
//                   TikTok P-2: revenue 600,000, quantity 2.
//                   Shopee P-1: revenue 350,000, quantity 1.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000a2';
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

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line, settlement_line, stock_movement, stock_location, listing, listing_component, sku, product cascade;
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

  const orders = await testDb.db
    .insert(salesOrder)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'A-1',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'A-2',
        orderTime: new Date('2026-11-12T11:00:00+07:00'),
        status: 'cancelled',
        outcome: 'buyer_cancel',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'A-3',
        orderTime: new Date('2026-11-13T10:00:00+07:00'),
        status: 'returned',
        outcome: 'return_refund',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'A-4',
        orderTime: new Date('2026-11-14T10:00:00+07:00'),
        status: 'shipping',
        outcome: 'unclassified',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_SHOPEE,
        platformOrderId: 'S-1',
        orderTime: new Date('2026-11-13T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
    ])
    .returning();
  const [a1, a2, a3, a4, s1] = orders;

  await testDb.db.insert(orderLine).values([
    {
      businessId: 'biz-a',
      salesOrderId: a1.id,
      lineNo: 1,
      sku: 'P-1',
      productName: 'Ao trang',
      quantity: 2,
      unitPrice: 500_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: a1.id,
      lineNo: 2,
      sku: 'P-2',
      productName: 'Quan den',
      quantity: 1,
      unitPrice: 300_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: a2.id,
      lineNo: 1,
      sku: 'P-1',
      productName: 'Ao trang',
      quantity: 5,
      unitPrice: 500_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: a3.id,
      lineNo: 1,
      sku: 'P-2',
      productName: 'Quan den',
      quantity: 3,
      unitPrice: 300_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: a4.id,
      lineNo: 1,
      sku: 'P-2',
      productName: 'Quan den',
      quantity: 1,
      unitPrice: 300_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: s1.id,
      lineNo: 1,
      sku: 'P-1',
      productName: 'Ao trang',
      quantity: 1,
      unitPrice: 400_000,
      discount: 50_000,
      sourceCode: 'import_file',
    },
  ]);
}, 60_000);

describe('loadTopProducts', () => {
  it('should refuse a User without the Sales grant with TopProductsForbiddenError', async () => {
    await testDb.actAsApp();
    await expect(
      loadTopProducts(testDb.db, scopeNone, range, {}, 10),
    ).rejects.toBeInstanceOf(TopProductsForbiddenError);
  }, 60_000);

  it('should rank the shop and SKU rows by net revenue', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    expect(
      page.byRevenue.map(row => [row.shopName, row.sku, row.revenue]),
    ).toEqual([
      ['Shop TikTok', 'P-1', 1_000_000],
      ['Shop TikTok', 'P-2', 600_000],
      ['Shop Shopee', 'P-1', 350_000],
    ]);
  }, 60_000);

  it('should rank the same rows by quantity, ties by SKU', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    expect(
      page.byQuantity.map(row => [row.shopName, row.sku, row.quantity]),
    ).toEqual([
      ['Shop TikTok', 'P-1', 2],
      ['Shop TikTok', 'P-2', 2],
      ['Shop Shopee', 'P-1', 1],
    ]);
  }, 60_000);

  it('should count completed and in-progress orders, and leave out cancelled and returned ones', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    const tiktokP2 = page.byRevenue.find(
      row => row.shopName === 'Shop TikTok' && row.sku === 'P-2',
    );
    expect(tiktokP2).toMatchObject({ revenue: 600_000, quantity: 2 });
  }, 60_000);

  it('should give each row the product name of its SKU', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    expect(page.byRevenue[1].productName).toBe('Quan den');
  }, 60_000);

  it('should keep only the first N rows of each ranking', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 1);

    expect(page.byRevenue).toHaveLength(1);
    expect(page.byQuantity).toHaveLength(1);
    expect(page.byRevenue[0]).toMatchObject({ sku: 'P-1', revenue: 1_000_000 });
  }, 60_000);

  it('should apply the shop filter', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(
      testDb.db,
      scopeSales,
      range,
      { shop: SHOP_SHOPEE },
      10,
    );

    expect(page.byRevenue.map(row => row.shopName)).toEqual(['Shop Shopee']);
  }, 60_000);

  it('should apply the platform filter', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(
      testDb.db,
      scopeSales,
      range,
      { platform: 'shopee' },
      10,
    );

    expect(page.byRevenue.map(row => row.shopName)).toEqual(['Shop Shopee']);
  }, 60_000);

  it('should return empty rankings when no order falls in the period', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(
      testDb.db,
      scopeSales,
      { from: '2026-01-01', to: '2026-01-02' },
      {},
      10,
    );

    expect(page).toEqual({ byRevenue: [], byQuantity: [] });
  }, 60_000);
});
