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
import {
  loadProblemProducts,
  ProblemProductsForbiddenError,
} from '../problem-products';

// Products with problems (T-53, plan S3). Fake data only. Expected numbers worked out by hand.
// Today 2026-11-30: the current window is 2026-11-01 to 2026-11-30, the prior one 2026-10-02 to
// 2026-10-31. Default thresholds: at least 10 orders for the rate, cancel or return 10% or more,
// revenue down 30% or more, cover of 7 days or less.
//
// AO (stock 100, 1 to 1): 10 orders now, 9 valid (900,000 revenue, 9 units), 1 failed delivery
//   (cancelled). Prior revenue 1,000,000 (not down). Reason: high cancel or return, main outcome
//   failed delivery. Cover 333 days, not nearly out.
// QUAN (stock 5, 1 to 1, and a combo P-COMBO of 2 QUAN): now 3 orders, 4 units (2 units from
//   two single orders of 100,000 each, and 2 units from one combo line of 150,000 that goes all to
//   QUAN), revenue 350,000; prior 600,000 (down 41.7%). Reason: sharp drop only (3 orders is under
//   the 10 for the rate).
// MU (no stock row, sold): 3 orders of 1 unit at 50,000 now. Reason: out of stock.
// DEP (stock 7): one order of 30 units at 10,000 now (300,000). Cover 7 days: nearly out.
// VAY (no stock, no sales): not listed.

const SHOP_TIKTOK = '00000000-0000-4000-8000-0000000000a1';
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
      { businessId: 'biz-a', name: 'Vay' },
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
      ['P-AO', 'P-QUAN', 'P-COMBO', 'P-MU', 'P-DEP'].map(code => ({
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
  await testDb.db.insert(listingComponent).values([
    {
      businessId: 'biz-a',
      listingId: listingByCode('P-AO').id,
      skuId: skuByName('Ao').id,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingByCode('P-QUAN').id,
      skuId: skuByName('Quan').id,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingByCode('P-COMBO').id,
      skuId: skuByName('Quan').id,
      quantity: 2,
    },
    {
      businessId: 'biz-a',
      listingId: listingByCode('P-MU').id,
      skuId: skuByName('Mu').id,
      quantity: 1,
    },
    {
      businessId: 'biz-a',
      listingId: listingByCode('P-DEP').id,
      skuId: skuByName('Dep').id,
      quantity: 1,
    },
  ]);

  // Orders: one row each, with its lines below.
  const orderSpecs: {
    id: string;
    day: string;
    status: string;
    outcome: string;
    lines: { sku: string; quantity: number; unitPrice: number }[];
  }[] = [];
  // AO: 10 orders in November, the 10th failed delivery.
  for (let index = 1; index <= 10; index += 1) {
    const day = `2026-11-${String(index).padStart(2, '0')}`;
    const failed = index === 10;
    orderSpecs.push({
      id: `AO-${index}`,
      day,
      status: failed ? 'cancelled' : 'completed',
      outcome: failed ? 'failed_delivery' : 'valid',
      lines: [{ sku: 'P-AO', quantity: 1, unitPrice: 100_000 }],
    });
  }
  // AO prior: two valid orders in October, 500,000 each.
  orderSpecs.push(
    {
      id: 'AO-P1',
      day: '2026-10-10',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-AO', quantity: 1, unitPrice: 500_000 }],
    },
    {
      id: 'AO-P2',
      day: '2026-10-11',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-AO', quantity: 1, unitPrice: 500_000 }],
    },
  );
  // QUAN: two single orders, one combo line, and one prior order of 600,000.
  orderSpecs.push(
    {
      id: 'QUAN-1',
      day: '2026-11-05',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-QUAN', quantity: 1, unitPrice: 100_000 }],
    },
    {
      id: 'QUAN-2',
      day: '2026-11-06',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-QUAN', quantity: 1, unitPrice: 100_000 }],
    },
    {
      id: 'QUAN-C',
      day: '2026-11-07',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-COMBO', quantity: 1, unitPrice: 150_000 }],
    },
    {
      id: 'QUAN-P',
      day: '2026-10-15',
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-QUAN', quantity: 1, unitPrice: 600_000 }],
    },
  );
  // MU: three orders of one unit at 50,000; nothing in stock.
  for (let index = 1; index <= 3; index += 1) {
    orderSpecs.push({
      id: `MU-${index}`,
      day: `2026-11-1${index}`,
      status: 'completed',
      outcome: 'valid',
      lines: [{ sku: 'P-MU', quantity: 1, unitPrice: 50_000 }],
    });
  }
  // DEP: one order of 30 units at 10,000.
  orderSpecs.push({
    id: 'DEP-1',
    day: '2026-11-20',
    status: 'completed',
    outcome: 'valid',
    lines: [{ sku: 'P-DEP', quantity: 30, unitPrice: 10_000 }],
  });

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
  const orderIdOf = (platformOrderId: string) =>
    orders.find(order => order.platformOrderId === platformOrderId)!.id;
  await testDb.db.insert(orderLine).values(
    orderSpecs.flatMap(spec =>
      spec.lines.map((line, index) => ({
        businessId: 'biz-a',
        salesOrderId: orderIdOf(spec.id),
        lineNo: index + 1,
        sku: line.sku,
        productName: 'Mặt hàng',
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        sourceCode: 'import_file',
      })),
    ),
  );
  await testDb.actAsApp();
});

describe('loadProblemProducts', () => {
  it('should list only the products with a problem, ordered by revenue then name', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);

    expect(page.rows.map(row => row.itemName)).toEqual([
      'Mu MU-1',
      'Dep DEP-1',
      'Quan QUAN-1',
      'Ao AO-1',
    ]);
  });

  it('should flag high cancel or return with the main outcome and the figures', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);
    const ao = page.rows.find(row => row.itemName === 'Ao AO-1')!;

    expect(ao.reasons).toEqual(['high_cancel_return']);
    expect(ao.placedNow).toBe(10);
    expect(ao.endedNow).toBe(1);
    expect(ao.mainOutcome).toBe('failed_delivery');
    expect(ao.revenueNow).toBe(900_000);
    expect(ao.revenuePrior).toBe(1_000_000);
  });

  it('should flag a sharp drop with the combo units and split value', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);
    const quan = page.rows.find(row => row.itemName === 'Quan QUAN-1')!;

    expect(quan.reasons).toEqual(['sharp_drop']);
    expect(quan.unitsNow).toBe(4);
    expect(quan.revenueNow).toBe(350_000);
    expect(quan.revenuePrior).toBe(600_000);
    expect(quan.placedNow).toBe(3);
  });

  it('should flag selling while out of stock', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);
    const mu = page.rows.find(row => row.itemName === 'Mu MU-1')!;

    expect(mu.reasons).toEqual(['out_of_stock']);
    expect(mu.stock).toBe(0);
    expect(mu.daysOfCover).toBe(0);
  });

  it('should flag nearly out when stock covers exactly 7 days', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);
    const dep = page.rows.find(row => row.itemName === 'Dep DEP-1')!;

    expect(dep.reasons).toEqual(['nearly_out']);
    expect(dep.daysOfCover).toBe(7);
  });

  it('should not list an item with no stock and no sales', async () => {
    const page = await loadProblemProducts(testDb.db, scopeSales, TODAY);

    expect(page.rows.some(row => row.itemName.startsWith('Vay'))).toBe(false);
  });

  it('should refuse a User without Sales permission', async () => {
    await expect(
      loadProblemProducts(testDb.db, scopeNone, TODAY),
    ).rejects.toBeInstanceOf(ProblemProductsForbiddenError);
  });
});
