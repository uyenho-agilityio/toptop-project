// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  listing,
  listingComponent,
  member,
  memberPermission,
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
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
const PRODUCT_AO = '00000000-0000-4000-8000-0000000000c1';
const PRODUCT_QUAN = '00000000-0000-4000-8000-0000000000c2';
const SKU_AO = '00000000-0000-4000-8000-0000000000d1';
const SKU_QUAN = '00000000-0000-4000-8000-0000000000d2';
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

// Rows are base items (T-51, design-t51.md round 7). The item name is "<product> <code>".
// Listings: TikTok P-1 → AO × 1; TikTok P-2 → QUAN × 1; TikTok P-3 (combo) → AO × 2 + QUAN × 1;
// Shopee P-1 → AO × 1. X-9 has no listing (unlinked).
//
// Valid orders: completed and in-progress (shipping) count; cancelled and returned do not.
//   TikTok A-1 completed, 2026-11-12: P-1 × 2 at 500,000 (1,000,000); P-2 × 1 at 300,000;
//                                     X-9 × 1 at 100,000.
//   TikTok A-2 cancelled, 2026-11-12: P-1 × 5 (left out).
//   TikTok A-3 returned, 2026-11-13: P-2 × 3 (left out).
//   TikTok A-4 shipping, 2026-11-14: P-2 × 1 at 300,000; P-3 × 1 at 900,000.
//   Shopee S-1 completed, 2026-11-13: P-1 × 1 at 400,000, discount 50,000 (350,000).
//
// Combo P-3 splits its value by component units: AO has 2 units, QUAN has 1, so AO gets 600,000
// and QUAN gets 300,000.
//
// Rows:
//   AO   (Ao AO-1):    quantity 5 (2 + 1 + 2), revenue 1,950,000 (1,000,000 + 350,000 + 600,000).
//   QUAN (Quan QUAN-1): quantity 3 (1 + 1 + 1), revenue 900,000 (300,000 + 300,000 + 300,000).
//   Unlinked:           quantity 1, revenue 100,000.

const AO_NAME = 'Ao AO-1';
const QUAN_NAME = 'Quan QUAN-1';
const UNLINKED_NAME = 'Chưa liên kết';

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

  await testDb.db.insert(product).values([
    { id: PRODUCT_AO, businessId: 'biz-a', name: 'Ao' },
    { id: PRODUCT_QUAN, businessId: 'biz-a', name: 'Quan' },
  ]);
  await testDb.db.insert(sku).values([
    {
      id: SKU_AO,
      businessId: 'biz-a',
      productId: PRODUCT_AO,
      code: 'AO-1',
      unit: 'cái',
    },
    {
      id: SKU_QUAN,
      businessId: 'biz-a',
      productId: PRODUCT_QUAN,
      code: 'QUAN-1',
      unit: 'cái',
    },
  ]);
  const [listingP1, listingP2, listingP3, listingShopeeP1] = await testDb.db
    .insert(listing)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-1',
        name: 'Ao TikTok',
        status: 'linked',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-2',
        name: 'Quan TikTok',
        status: 'linked',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-3',
        name: 'Combo TikTok',
        status: 'linked',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_SHOPEE,
        platformSkuId: 'P-1',
        name: 'Ao Shopee',
        status: 'linked',
      },
    ])
    .returning();
  await testDb.db.insert(listingComponent).values([
    {
      businessId: 'biz-a',
      listingId: listingP1.id,
      skuId: SKU_AO,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingP2.id,
      skuId: SKU_QUAN,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingP3.id,
      skuId: SKU_AO,
      quantity: 2,
    },
    {
      businessId: 'biz-a',
      listingId: listingP3.id,
      skuId: SKU_QUAN,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingShopeeP1.id,
      skuId: SKU_AO,
      quantity: 1,
    },
  ]);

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
      salesOrderId: a1.id,
      lineNo: 3,
      sku: 'X-9',
      productName: 'Phu kien',
      quantity: 1,
      unitPrice: 100_000,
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
      salesOrderId: a4.id,
      lineNo: 2,
      sku: 'P-3',
      productName: 'Combo ao quan',
      quantity: 1,
      unitPrice: 900_000,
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

  it('should rank the base items by net revenue, a combo split by its component units', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    expect(page.byRevenue.map(row => [row.itemName, row.revenue])).toEqual([
      [AO_NAME, 1_950_000],
      [QUAN_NAME, 900_000],
      [UNLINKED_NAME, 100_000],
    ]);
  }, 60_000);

  it('should rank the same items by quantity, counting a combo by its base units', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    expect(page.byQuantity.map(row => [row.itemName, row.quantity])).toEqual([
      [AO_NAME, 5],
      [QUAN_NAME, 3],
      [UNLINKED_NAME, 1],
    ]);
  }, 60_000);

  it('should count completed and in-progress orders, and leave out cancelled and returned ones', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 10);

    const quan = page.byQuantity.find(row => row.itemName === QUAN_NAME);
    expect(quan).toMatchObject({ quantity: 3, revenue: 900_000 });
  }, 60_000);

  it('should keep only the first N rows of each ranking', async () => {
    await testDb.actAsApp();
    const page = await loadTopProducts(testDb.db, scopeSales, range, {}, 1);

    expect(page.byRevenue).toHaveLength(1);
    expect(page.byQuantity).toHaveLength(1);
    expect(page.byRevenue[0]).toMatchObject({
      itemName: AO_NAME,
      revenue: 1_950_000,
    });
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

    expect(page.byRevenue.map(row => [row.itemName, row.revenue])).toEqual([
      [AO_NAME, 350_000],
    ]);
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

    expect(page.byQuantity.map(row => [row.itemName, row.quantity])).toEqual([
      [AO_NAME, 1],
    ]);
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
