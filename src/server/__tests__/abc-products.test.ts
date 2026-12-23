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
import { AbcProductsForbiddenError, loadAbcProducts } from '../abc-products';

// ABC product classification (T-141, plan S3). Fake data only. Expected numbers worked out by hand.
// The period 2026-11-01 to 2026-11-30 (30 days). Valid net revenue per stock item:
//   AO   800,000 (one order), stock 100 → A, push.
//   QUAN 150,000 (one order), stock 5 → starts at 80%, so B, discount or promote.
//   MU   50,000 (one order), no stock → starts at 95%, so C, stop.
//   DEP  no sales, stock 7 → zero revenue, listed apart.
// A cancelled AO order of 999,999 is not valid revenue and does not count.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
const PERIOD = { from: '2026-11-01', to: '2026-11-30' };
const NO_FILTERS = {};
const FIRST_PAGE = { page: 1, pageSize: 15 };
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
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line, settlement_line, stock_movement, stock_location, listing, listing_component, sku, product, threshold cascade;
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

  const products = await testDb.db
    .insert(product)
    .values([
      { businessId: 'biz-a', name: 'Ao' },
      { businessId: 'biz-a', name: 'Quan' },
      { businessId: 'biz-a', name: 'Mu' },
      { businessId: 'biz-a', name: 'Dep' },
    ])
    .returning();
  const skus = await testDb.db
    .insert(sku)
    .values(
      products.map(item => ({
        businessId: 'biz-a',
        productId: item.id,
        code: `${item.name.toUpperCase()}-1`,
        unit: 'cái',
      })),
    )
    .returning();
  const skuByName = (name: string) =>
    skus.find(item => item.code.startsWith(name.toUpperCase()))!;

  const [location] = await testDb.db
    .insert(stockLocation)
    .values({ businessId: 'biz-a', name: 'Kho chính', isDefault: true })
    .returning();
  const receipt = (name: string, quantity: number) => ({
    businessId: 'biz-a',
    skuId: skuByName(name).id,
    locationId: location.id,
    movementType: 'receipt',
    quantity,
    effectiveDate: '2026-10-01',
    createdBy: 'user-sales',
  });
  await testDb.db
    .insert(stockMovement)
    .values([receipt('Ao', 100), receipt('Quan', 5), receipt('Dep', 7)]);

  const listings = await testDb.db
    .insert(listing)
    .values(
      ['P-AO', 'P-QUAN', 'P-MU', 'P-DEP'].map(code => ({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformSkuId: code,
        name: code,
        status: 'linked',
      })),
    )
    .returning();
  const listingByCode = (code: string) =>
    listings.find(row => row.platformSkuId === code)!;
  await testDb.db.insert(listingComponent).values(
    [
      ['P-AO', 'Ao'],
      ['P-QUAN', 'Quan'],
      ['P-MU', 'Mu'],
      ['P-DEP', 'Dep'],
    ].map(([code, name]) => ({
      businessId: 'biz-a',
      listingId: listingByCode(code).id,
      skuId: skuByName(name).id,
      quantity: 1,
    })),
  );

  const orderSpecs: {
    id: string;
    day: string;
    status: string;
    outcome: string;
    sku: string;
    unitPrice: number;
  }[] = [
    {
      id: 'AO-1',
      day: '2026-11-05',
      status: 'completed',
      outcome: 'valid',
      sku: 'P-AO',
      unitPrice: 800_000,
    },
    {
      id: 'AO-X',
      day: '2026-11-08',
      status: 'cancelled',
      outcome: 'buyer_cancel',
      sku: 'P-AO',
      unitPrice: 999_999,
    },
    {
      id: 'QUAN-1',
      day: '2026-11-06',
      status: 'completed',
      outcome: 'valid',
      sku: 'P-QUAN',
      unitPrice: 150_000,
    },
    {
      id: 'MU-1',
      day: '2026-11-07',
      status: 'completed',
      outcome: 'valid',
      sku: 'P-MU',
      unitPrice: 50_000,
    },
  ];
  const orders = await testDb.db
    .insert(salesOrder)
    .values(
      orderSpecs.map(spec => ({
        businessId: 'biz-a',
        shopId: SHOP_TIKTOK,
        platformOrderId: spec.id,
        orderTime: new Date(`${spec.day}T10:00:00+07:00`),
        status: spec.status,
        outcome: spec.outcome,
        sourceCode: 'import_file',
      })),
    )
    .returning();
  await testDb.db.insert(orderLine).values(
    orderSpecs.map(spec => ({
      businessId: 'biz-a',
      salesOrderId: orders.find(order => order.platformOrderId === spec.id)!.id,
      lineNo: 1,
      sku: spec.sku,
      productName: 'Mặt hàng',
      quantity: 1,
      unitPrice: spec.unitPrice,
      sourceCode: 'import_file',
    })),
  );
});

describe('loadAbcProducts', () => {
  it('should classify items A, B and C by valid net revenue with their actions', async () => {
    const page = await loadAbcProducts(
      testDb.db,
      scopeSales,
      PERIOD,
      NO_FILTERS,
      FIRST_PAGE,
    );

    expect(page.rows.map(row => [row.itemName, row.group, row.action])).toEqual(
      [
        ['Ao AO-1', 'A', 'push'],
        ['Quan QUAN-1', 'B', 'discount_or_promote'],
        ['Mu MU-1', 'C', 'stop'],
      ],
    );
  });

  it('should give the cumulative share of each item', async () => {
    const page = await loadAbcProducts(
      testDb.db,
      scopeSales,
      PERIOD,
      NO_FILTERS,
      FIRST_PAGE,
    );

    expect(page.rows.map(row => row.cumulativeShare)).toEqual([0.8, 0.95, 1]);
  });

  it('should list an item with no valid sales apart from A, B and C', async () => {
    const page = await loadAbcProducts(
      testDb.db,
      scopeSales,
      PERIOD,
      NO_FILTERS,
      FIRST_PAGE,
    );

    expect(page.excluded.map(row => row.itemName)).toEqual(['Dep DEP-1']);
    expect(page.excludedPaging.total).toBe(1);
  });

  it('should keep a 30-day period as it was chosen', async () => {
    const page = await loadAbcProducts(
      testDb.db,
      scopeSales,
      PERIOD,
      NO_FILTERS,
      FIRST_PAGE,
    );

    expect(page.isExtended).toBe(false);
    expect(page.from).toBe('2026-11-01');
    expect(page.to).toBe('2026-11-30');
  });

  it('should extend a shorter period to the last 30 days and say so', async () => {
    const page = await loadAbcProducts(
      testDb.db,
      scopeSales,
      { from: '2026-11-20', to: '2026-11-25' },
      NO_FILTERS,
      FIRST_PAGE,
    );

    expect(page.isExtended).toBe(true);
    expect(page.from).toBe('2026-10-27');
    expect(page.to).toBe('2026-11-25');
    expect(page.rows.map(row => row.itemName)).toEqual([
      'Ao AO-1',
      'Quan QUAN-1',
      'Mu MU-1',
    ]);
  });

  it('should refuse a scope without the Sales grant', async () => {
    await expect(
      loadAbcProducts(testDb.db, scopeNone, PERIOD, NO_FILTERS, FIRST_PAGE),
    ).rejects.toThrow(AbcProductsForbiddenError);
  });
});
