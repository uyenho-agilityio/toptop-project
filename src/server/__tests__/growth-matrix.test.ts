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
import { GrowthMatrixForbiddenError, loadGrowthMatrix } from '../growth-matrix';

// The growth and margin matrix read (T-142, spec Q-SAL-8). Fake data only. Expected numbers are
// worked out by hand. The current period is 2026-11-10 to 2026-11-16; the previous period is
// 2026-11-03 to 2026-11-09 (the same length here, as the period filter gives for a week).
// Item AO (listing P-1): current revenue 1,000,000, profit 446,154 (margin 0.446154, as in
// the T-50 test); previous revenue 500,000, so growth is 100%. High margin and growing: Star.
// Item QUAN (listing P-2): current revenue 200,000 with no stock sale, so no cost: not plotted.
// The unlinked row (SKU X-9): current revenue 300,000, no link to an item: not plotted.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const PRODUCT_AO = '00000000-0000-4000-8000-0000000000c1';
const SKU_AO = '00000000-0000-4000-8000-0000000000c2';
const PRODUCT_QUAN = '00000000-0000-4000-8000-0000000000c3';
const SKU_QUAN = '00000000-0000-4000-8000-0000000000c4';
const LISTING_P1 = '00000000-0000-4000-8000-0000000000d1';
const LISTING_P2 = '00000000-0000-4000-8000-0000000000d2';
const LOCATION = '00000000-0000-4000-8000-0000000000e1';
const CURRENT = { from: '2026-11-10', to: '2026-11-16' };
const PREVIOUS = { from: '2026-11-03', to: '2026-11-09' };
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
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line, settlement_line, stock_movement, stock_location, listing, listing_component, sku, product, cost_setting cascade;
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
  await testDb.db.insert(listing).values([
    {
      id: LISTING_P1,
      businessId: 'biz-a',
      shopId: SHOP_TIKTOK,
      platformSkuId: 'P-1',
      name: 'Ao TikTok',
      status: 'linked',
    },
    {
      id: LISTING_P2,
      businessId: 'biz-a',
      shopId: SHOP_TIKTOK,
      platformSkuId: 'P-2',
      name: 'Quan TikTok',
      status: 'linked',
    },
  ]);
  await testDb.db.insert(listingComponent).values([
    { businessId: 'biz-a', listingId: LISTING_P1, skuId: SKU_AO, quantity: 1 },
    {
      businessId: 'biz-a',
      listingId: LISTING_P2,
      skuId: SKU_QUAN,
      quantity: 1,
    },
  ]);
  // Packaging is entered as 0 for TikTok Shop, so the profit of AO is known (as in the T-50 test).
  await testDb.db.insert(costSetting).values({
    businessId: 'biz-a',
    platform: 'tiktok_shop',
    packagingPerOrder: 0,
  });
  const [location] = await testDb.db
    .insert(stockLocation)
    .values({
      id: LOCATION,
      businessId: 'biz-a',
      name: 'Kho chính',
      isDefault: true,
    })
    .returning();

  const insertOrder = async (platformOrderId: string, orderTime: string) => {
    const [order] = await testDb.db
      .insert(salesOrder)
      .values({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId,
        orderTime: new Date(orderTime),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      })
      .returning();
    return order;
  };

  // A-0: the previous period, AO 1 × 500,000.
  const previousOrder = await insertOrder('A-0', '2026-11-05T10:00:00+07:00');
  await testDb.db.insert(orderLine).values({
    businessId: 'biz-a',
    salesOrderId: previousOrder.id,
    lineNo: 1,
    sku: 'P-1',
    quantity: 1,
    unitPrice: 500_000,
    sourceCode: 'import_file',
  });

  // A-1: the current period, AO 2 × 500,000 and the unlinked X-9 300,000 (as in the T-50 test).
  const order = await insertOrder('A-1', '2026-11-12T10:00:00+07:00');
  const [lineP1] = await testDb.db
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
    locationId: location.id,
    orderLineId: lineP1.id,
    movementType: 'sale',
    quantity: -2,
    effectiveDate: '2026-11-12',
    value: -400_000,
    createdBy: 'user-sales',
  });

  // The platform fee of A-1 is 200,000 (settled), so the profit of AO is known.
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

  // A-2: the current period, QUAN 200,000 with no stock sale, so no cost.
  const quanOrder = await insertOrder('A-2', '2026-11-13T10:00:00+07:00');
  await testDb.db.insert(orderLine).values({
    businessId: 'biz-a',
    salesOrderId: quanOrder.id,
    lineNo: 1,
    sku: 'P-2',
    quantity: 1,
    unitPrice: 200_000,
    sourceCode: 'import_file',
  });
}, 60_000);

const FIRST_PAGE = { page: 1, pageSize: 15 };
const loadFor = (scope = scopeSales, request = FIRST_PAGE) =>
  loadGrowthMatrix(
    testDb.db,
    scope,
    { current: CURRENT, previous: PREVIOUS },
    {},
    request,
  );

describe('loadGrowthMatrix', () => {
  it('should refuse a User without the Sales grant with GrowthMatrixForbiddenError', async () => {
    await testDb.actAsApp();
    await expect(loadFor(scopeNone)).rejects.toBeInstanceOf(
      GrowthMatrixForbiddenError,
    );
  }, 60_000);

  it('should plot AO as Star with 100% growth and a 0.446 margin, sized by its revenue', async () => {
    await testDb.actAsApp();
    const { dots } = await loadFor();

    const ao = dots.find(dot => dot.itemId === SKU_AO);
    expect(ao).toMatchObject({
      itemName: 'Ao AO-1',
      revenue: 1_000_000,
      growth: 1,
      quadrant: 'star',
    });
    expect(ao?.margin).toBeCloseTo(0.446154, 6);
  }, 60_000);

  it('should list QUAN as no cost and the unlinked row as not linked, and plot neither', async () => {
    await testDb.actAsApp();
    const { dots, excluded } = await loadFor();

    expect(dots.map(dot => dot.itemId)).toEqual([SKU_AO]);
    expect(excluded).toEqual(
      expect.arrayContaining([
        { itemId: SKU_QUAN, itemName: 'Quan QUAN-1', reason: 'no_cost' },
        { itemId: null, itemName: 'Chưa liên kết', reason: 'unlinked' },
      ]),
    );
  }, 60_000);

  it('should page the list of items not plotted on the server, two in all with one per page', async () => {
    await testDb.actAsApp();
    const page = await loadFor(scopeSales, { page: 2, pageSize: 1 });

    expect(page.excluded).toHaveLength(1);
    expect(page.excludedPaging).toMatchObject({
      page: 2,
      pageCount: 2,
      total: 2,
      from: 2,
      to: 2,
    });
  }, 60_000);

  it('should not count the orders of another Business', async () => {
    await testDb.actAsApp();
    const { dots, excluded } = await loadFor({
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(dots).toEqual([]);
    expect(excluded).toEqual([]);
  }, 60_000);
});
