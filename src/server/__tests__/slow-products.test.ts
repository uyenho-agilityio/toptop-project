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
  stockLocation,
  stockMovement,
  user,
} from '../database/tables';
import { loadSlowProducts, SlowProductsForbiddenError } from '../slow-products';

// The slow-selling base items (T-52, plan S3). Fake data only. Expected numbers worked out by hand.
// Today 2026-11-30: the current window is 2026-11-01 to 2026-11-30, the prior one 2026-10-02 to
// 2026-10-31. Default thresholds: under 3 orders, down 30%, cover over 90 days.
//
// Valid orders only (cancelled and returned are left out). Platform SKU P-COMBO is a combo of
// QUAN × 2, so one combo line counts 2 units of QUAN. X-9 has no listing (unlinked, ignored).
//
// AO  (stock 100): current 1 order, 2 units, revenue 200,000 (CUR-1; CUR-2 cancelled);
//                  prior revenue 1,000,000. Reasons: few orders, down, long stock (cover 1,500 days).
// QUAN (stock 500): current 4 orders (CUR-3 to CUR-6), 5 units (3 + 2 from the combo),
//                  revenue 700,000; prior 300,000 (not down). Reason: long stock (cover 3,000 days).
// NON (stock 50): no sales at all. Reasons: few orders, long stock (no sales); cover null.
// VAY (no stock): no sales, no stock: not listed.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const PRODUCT_AO = '00000000-0000-4000-8000-0000000000c1';
const PRODUCT_QUAN = '00000000-0000-4000-8000-0000000000c2';
const PRODUCT_NON = '00000000-0000-4000-8000-0000000000c3';
const PRODUCT_VAY = '00000000-0000-4000-8000-0000000000c4';
const SKU_AO = '00000000-0000-4000-8000-0000000000d1';
const SKU_QUAN = '00000000-0000-4000-8000-0000000000d2';
const SKU_NON = '00000000-0000-4000-8000-0000000000d3';
const SKU_VAY = '00000000-0000-4000-8000-0000000000d4';
const TODAY = '2026-11-30';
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
  await testDb.db.insert(shop).values({
    id: SHOP_TIKTOK,
    businessId: 'biz-a',
    name: 'Shop TikTok',
    platformCode: 'tiktok_shop',
    sourceCode: 'manual_entry',
  });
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
    { id: PRODUCT_NON, businessId: 'biz-a', name: 'Non' },
    { id: PRODUCT_VAY, businessId: 'biz-a', name: 'Vay' },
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
    {
      id: SKU_NON,
      businessId: 'biz-a',
      productId: PRODUCT_NON,
      code: 'NON-1',
      unit: 'cái',
    },
    {
      id: SKU_VAY,
      businessId: 'biz-a',
      productId: PRODUCT_VAY,
      code: 'VAY-1',
      unit: 'cái',
    },
  ]);

  const [location] = await testDb.db
    .insert(stockLocation)
    .values({ businessId: 'biz-a', name: 'Kho chính', isDefault: true })
    .returning();
  await testDb.db.insert(stockMovement).values([
    {
      businessId: 'biz-a',
      skuId: SKU_AO,
      locationId: location.id,
      movementType: 'receipt',
      quantity: 100,
      effectiveDate: '2026-10-01',
      createdBy: 'user-sales',
    },
    {
      businessId: 'biz-a',
      skuId: SKU_QUAN,
      locationId: location.id,
      movementType: 'receipt',
      quantity: 500,
      effectiveDate: '2026-10-01',
      createdBy: 'user-sales',
    },
    {
      businessId: 'biz-a',
      skuId: SKU_NON,
      locationId: location.id,
      movementType: 'receipt',
      quantity: 50,
      effectiveDate: '2026-10-01',
      createdBy: 'user-sales',
    },
    {
      businessId: 'biz-a',
      skuId: SKU_NON,
      locationId: location.id,
      movementType: 'receipt',
      quantity: 30,
      effectiveDate: '2026-11-20',
      createdBy: 'user-sales',
    },
  ]);

  const [listingAo, listingQuan, listingCombo] = await testDb.db
    .insert(listing)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-AO',
        name: 'Ao TikTok',
        status: 'linked',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-QUAN',
        name: 'Quan TikTok',
        status: 'linked',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: 'P-COMBO',
        name: 'Combo TikTok',
        status: 'linked',
      },
    ])
    .returning();
  await testDb.db.insert(listingComponent).values([
    {
      businessId: 'biz-a',
      listingId: listingAo.id,
      skuId: SKU_AO,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingQuan.id,
      skuId: SKU_QUAN,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingCombo.id,
      skuId: SKU_QUAN,
      quantity: 2,
    },
  ]);

  const orders = await testDb.db
    .insert(salesOrder)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-1',
        orderTime: new Date('2026-11-10T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-2',
        orderTime: new Date('2026-11-11T10:00:00+07:00'),
        status: 'cancelled',
        outcome: 'buyer_cancel',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-3',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-4',
        orderTime: new Date('2026-11-13T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-5',
        orderTime: new Date('2026-11-14T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'CUR-6',
        orderTime: new Date('2026-11-15T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'PRI-1',
        orderTime: new Date('2026-10-10T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'PRI-2',
        orderTime: new Date('2026-10-11T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'X-1',
        orderTime: new Date('2026-11-16T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
    ])
    .returning();
  const byPlatformId = (id: string) =>
    orders.find(order => order.platformOrderId === id)!;

  const line = (
    platformOrderId: string,
    lineNo: number,
    skuCode: string,
    quantity: number,
    unitPrice: number,
  ) => ({
    businessId: 'biz-a',
    salesOrderId: byPlatformId(platformOrderId).id,
    lineNo,
    sku: skuCode,
    productName: 'Mặt hàng',
    quantity,
    unitPrice,
    sourceCode: 'import_file',
  });
  await testDb.db
    .insert(orderLine)
    .values([
      line('CUR-1', 1, 'P-AO', 2, 100_000),
      line('CUR-2', 1, 'P-AO', 5, 100_000),
      line('CUR-3', 1, 'P-QUAN', 1, 100_000),
      line('CUR-4', 1, 'P-QUAN', 1, 100_000),
      line('CUR-5', 1, 'P-QUAN', 1, 100_000),
      line('CUR-6', 1, 'P-COMBO', 1, 400_000),
      line('PRI-1', 1, 'P-AO', 10, 100_000),
      line('PRI-2', 1, 'P-QUAN', 3, 100_000),
      line('X-1', 1, 'X-9', 1, 100_000),
    ]);
});

describe('loadSlowProducts', () => {
  it('should list the slow-selling base items with their reasons, worst first', async () => {
    const page = await loadSlowProducts(testDb.db, scopeSales, TODAY);

    expect(page.rows.map(row => row.itemName)).toEqual([
      'Ao AO-1',
      'Non NON-1',
      'Quan QUAN-1',
    ]);
    expect(page.rows[0]).toMatchObject({
      ordersNow: 1,
      revenueNow: 200_000,
      revenuePrior: 1_000_000,
      unitsNow: 2,
      stock: 100,
      reasons: ['few_orders', 'down', 'long_stock'],
      daysOfCover: 1500,
    });
  });

  it('should count the combo units on the base item and list its cover', async () => {
    const page = await loadSlowProducts(testDb.db, scopeSales, TODAY);

    expect(page.rows[2]).toMatchObject({
      ordersNow: 4,
      revenueNow: 700_000,
      revenuePrior: 300_000,
      unitsNow: 5,
      stock: 500,
      reasons: ['long_stock'],
      daysOfCover: 3000,
    });
  });

  it('should list an item with stock and no sales, with no cover', async () => {
    const page = await loadSlowProducts(testDb.db, scopeSales, TODAY);

    expect(page.rows[1]).toMatchObject({
      itemName: 'Non NON-1',
      ordersNow: 0,
      unitsNow: 0,
      stock: 80,
      reasons: ['few_orders', 'long_stock'],
      daysOfCover: null,
    });
  });

  it('should end the windows and count the stock on the chosen day', async () => {
    // As of 2026-11-11: the current window is 2026-10-13 to 2026-11-11, the prior one
    // 2026-09-13 to 2026-10-12. CUR-3 to CUR-6 (November 12 to 15) and the 30 units received on
    // November 20 are after that day, so they are left out.
    const page = await loadSlowProducts(testDb.db, scopeSales, '2026-11-11');

    expect(page.rows.map(row => row.itemName)).toEqual([
      'Quan QUAN-1',
      'Ao AO-1',
      'Non NON-1',
    ]);
    expect(page.rows[0]).toMatchObject({
      ordersNow: 0,
      revenueNow: 0,
      revenuePrior: 300_000,
      unitsNow: 0,
      stock: 500,
      reasons: ['few_orders', 'down', 'long_stock'],
    });
    expect(page.rows[2]).toMatchObject({ stock: 50 });
  });

  it('should refuse a scope without the Sales grant', async () => {
    await expect(
      loadSlowProducts(testDb.db, scopeNone, TODAY),
    ).rejects.toBeInstanceOf(SlowProductsForbiddenError);
  });
});
