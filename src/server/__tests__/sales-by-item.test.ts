// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  costSetting,
  listing,
  listingComponent,
  member,
  memberPermission,
  orderLine,
  product,
  salesOrder,
  settlementLine,
  shop,
  sku,
  stockLocation,
  stockMovement,
  user,
} from '../database/tables';
import { loadSalesByItem, SalesByItemForbiddenError } from '../sales-by-item';

// The Platforms tab read (T-50). Fake data only. Expected numbers are worked out by hand.
// Shop TikTok has one linked listing (P-1 → item AO) and one unlinked SKU (X-9).
// Order A-1: line P-1 × 2 at 500,000 (1,000,000) and line X-9 × 1 at 300,000.
// The platform fee of A-1 is 200,000; it is split by line value: P-1 gets 153,846 and
// X-9 gets the remainder, 46,154. The stock sale of P-1 costs 400,000.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const PRODUCT_AO = '00000000-0000-4000-8000-0000000000c1';
const SKU_AO = '00000000-0000-4000-8000-0000000000c2';
const LISTING_P1 = '00000000-0000-4000-8000-0000000000d1';
const LOCATION = '00000000-0000-4000-8000-0000000000e1';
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

  await testDb.db.insert(product).values({
    id: PRODUCT_AO,
    businessId: 'biz-a',
    name: 'Ao',
  });
  await testDb.db.insert(sku).values({
    id: SKU_AO,
    businessId: 'biz-a',
    productId: PRODUCT_AO,
    code: 'AO-1',
    unit: 'cái',
  });
  await testDb.db.insert(listing).values({
    id: LISTING_P1,
    businessId: 'biz-a',
    shopId: SHOP_TIKTOK,
    platformSkuId: 'P-1',
    name: 'Ao TikTok',
    status: 'linked',
  });
  await testDb.db.insert(listingComponent).values({
    businessId: 'biz-a',
    listingId: LISTING_P1,
    skuId: SKU_AO,
    quantity: 1,
  });
  // Packaging is entered as 0 for TikTok Shop, so the profit is known (spec Q-PRF-3).
  await testDb.db.insert(costSetting).values({
    businessId: 'biz-a',
    platform: 'tiktok_shop',
    packagingPerOrder: 0,
  });
  await testDb.db.insert(stockLocation).values({
    id: LOCATION,
    businessId: 'biz-a',
    name: 'Kho chính',
    isDefault: true,
  });

  const [order] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: SHOP_TIKTOK,
      platformOrderId: 'A-1',
      orderTime: new Date('2026-11-12T10:00:00+07:00'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'import_file',
    })
    .returning();
  const [lineP1, lineX9] = await testDb.db
    .insert(orderLine)
    .values([
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 1,
        sku: 'P-1',
        quantity: 2,
        unitPrice: 500_000,
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 2,
        sku: 'X-9',
        quantity: 1,
        unitPrice: 300_000,
        sourceCode: 'import_file',
      },
    ])
    .returning();

  await testDb.db.insert(stockMovement).values({
    businessId: 'biz-a',
    skuId: SKU_AO,
    locationId: LOCATION,
    orderLineId: lineP1.id,
    movementType: 'sale',
    quantity: -2,
    effectiveDate: '2026-11-12',
    value: -400_000,
    createdBy: 'user-sales',
  });
  await testDb.db.insert(settlementLine).values({
    businessId: 'biz-a',
    shopId: SHOP_TIKTOK,
    settlementId: 'S-1',
    settledDate: '2026-11-15',
    settlementStatus: 'settled',
    platformOrderId: 'A-1',
    netAmount: 0,
    platformFee: -200_000,
    sourceCode: 'import_file',
  });
  void lineX9;
}, 60_000);

describe('loadSalesByItem', () => {
  it('should refuse a User without the Sales grant with SalesByItemForbiddenError', async () => {
    await testDb.actAsApp();
    await expect(
      loadSalesByItem(testDb.db, scopeNone, range, {}),
    ).rejects.toBeInstanceOf(SalesByItemForbiddenError);
  }, 60_000);

  it('should give the item its revenue, its split fee and its cost of goods', async () => {
    await testDb.actAsApp();
    const page = await loadSalesByItem(testDb.db, scopeSales, range, {});

    const ao = page.items.find(row => row.itemId === SKU_AO);
    expect(ao).toMatchObject({
      itemName: 'Ao AO-1',
      units: 2,
      revenue: 1_000_000,
      platformFees: 153_846,
      costOfGoods: 400_000,
      profit: 446_154,
    });
  }, 60_000);

  it('should give the unlinked row its revenue and fee, with no profit as its cost is not known', async () => {
    await testDb.actAsApp();
    const page = await loadSalesByItem(testDb.db, scopeSales, range, {});

    const unlinked = page.items.find(row => row.itemId === null);
    expect(unlinked).toMatchObject({
      itemName: 'Chưa liên kết',
      revenue: 300_000,
      platformFees: 46_154,
      profit: null,
    });
  }, 60_000);

  it('should not count the orders of another Business', async () => {
    await testDb.actAsApp();
    const page = await loadSalesByItem(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      range,
      {},
    );

    expect(page.items).toEqual([]);
  }, 60_000);

  it('should give one comparison row per platform, with no contribution while a fee is unknown', async () => {
    const SHOP_SHOPEE = '00000000-0000-4000-8000-0000000000a2';
    await testDb.db.insert(shop).values({
      id: SHOP_SHOPEE,
      businessId: 'biz-a',
      name: 'Shop Shopee',
      platformCode: 'shopee',
      sourceCode: 'manual_entry',
    });
    const [order] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_SHOPEE,
        platformOrderId: 'S-1',
        orderTime: new Date('2026-11-13T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      })
      .returning();
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: order.id,
      lineNo: 1,
      sku: 'P-1',
      quantity: 2,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    });

    await testDb.actAsApp();
    const page = await loadSalesByItem(testDb.db, scopeSales, range, {});

    expect(page.platforms).toHaveLength(2);
    const shopee = page.platforms.find(row => row.platform === 'shopee');
    expect(shopee).toMatchObject({
      revenue: 200_000,
      orders: 1,
      contributionProfit: null,
    });
    const tiktok = page.platforms.find(row => row.platform === 'tiktok_shop');
    expect(tiktok).toMatchObject({ revenue: 1_300_000, orders: 1 });
  }, 60_000);

  it('should not list an item when the period has only cancelled orders', async () => {
    const [cancelled] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'C-1',
        orderTime: new Date('2026-11-14T10:00:00+07:00'),
        status: 'cancelled',
        outcome: 'buyer_cancel',
        sourceCode: 'import_file',
      })
      .returning();
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: cancelled.id,
      lineNo: 1,
      sku: 'Z-7',
      quantity: 1,
      unitPrice: 200_000,
      sourceCode: 'import_file',
    });

    await testDb.actAsApp();
    const page = await loadSalesByItem(
      testDb.db,
      scopeSales,
      { from: '2026-11-14', to: '2026-11-14' },
      {},
    );

    expect(page.items).toEqual([]);
  }, 60_000);

  it('should not list an item for an unclassified order', async () => {
    const [unclassified] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'U-1',
        orderTime: new Date('2026-11-15T10:00:00+07:00'),
        status: 'to_ship',
        outcome: 'unclassified',
        sourceCode: 'import_file',
      })
      .returning();
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: unclassified.id,
      lineNo: 1,
      sku: 'Z-8',
      quantity: 1,
      unitPrice: 150_000,
      sourceCode: 'import_file',
    });

    await testDb.actAsApp();
    const page = await loadSalesByItem(
      testDb.db,
      scopeSales,
      { from: '2026-11-15', to: '2026-11-15' },
      {},
    );

    expect(page.items).toEqual([]);
  }, 60_000);

  it('should count a completed order as revenue even when its outcome is not classified', async () => {
    const [completed] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: 'H-1',
        orderTime: new Date('2026-11-16T10:00:00+07:00'),
        status: 'completed',
        outcome: 'unclassified',
        sourceCode: 'import_file',
      })
      .returning();
    await testDb.db.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: completed.id,
      lineNo: 1,
      sku: 'Z-9',
      quantity: 1,
      unitPrice: 250_000,
      sourceCode: 'import_file',
    });

    await testDb.actAsApp();
    const page = await loadSalesByItem(
      testDb.db,
      scopeSales,
      { from: '2026-11-16', to: '2026-11-16' },
      {},
    );

    expect(page.items.map(row => row.revenue)).toEqual([250_000]);
  }, 60_000);
});
