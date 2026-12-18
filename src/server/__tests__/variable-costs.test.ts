// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  costSetting,
  orderLine,
  product,
  salesOrder,
  settlementLine,
  shop,
  sku,
  stockLocation,
  stockMovement,
} from '../database/tables';
import { loadVariableCosts } from '../variable-costs';

// The variable costs of a Business in a range, read from its orders, settlements and rates
// (T-26). Hand-worked: one settled order of 1,000,000 with the settlement fees from the file,
// packaging 5,000 from the rates (the platform rate is not used because the order is settled).

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const range = { from: '2026-12-01', to: '2026-12-31', shopIds: [] as string[] };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate settlement_line, affiliate_line, cost_setting, stock_movement, stock_location, sku, product, order_line, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const [shopRow] = await testDb.db
    .select()
    .from(shop)
    .where(eq(shop.businessId, 'biz-a'));
  range.shopIds = [shopRow.id];

  const [order] = await testDb.db
    .insert(salesOrder)
    .values({
      outcome: 'valid',
      businessId: 'biz-a',
      shopId: shopRow.id,
      platformOrderId: 'P-1',
      orderTime: new Date('2026-12-05T10:00:00+07:00'),
      status: 'completed',
      sourceCode: 'import_file',
    })
    .returning({ id: salesOrder.id });
  await testDb.db.insert(orderLine).values({
    businessId: 'biz-a',
    salesOrderId: order.id,
    lineNo: 1,
    sku: 'SKU-1',
    quantity: 1,
    unitPrice: 1_000_000,
    sourceCode: 'import_file',
  });
  await testDb.db.insert(settlementLine).values({
    businessId: 'biz-a',
    shopId: shopRow.id,
    settlementId: 'S-1',
    settledDate: '2026-12-20',
    settlementStatus: 'settled',
    platformOrderId: 'P-1',
    platformFee: -150_000,
    transactionFee: -30_000,
    shippingFee: -20_000,
    withheldTax: -5_000,
    netAmount: 795_000,
    sourceCode: 'import_file',
  });
  await testDb.db.insert(costSetting).values({
    businessId: 'biz-a',
    platform: 'tiktok_shop',
    totalRate: 0.21,
    packagingPerOrder: 5_000,
  });

  await testDb.actAsApp();
});

describe('loadVariableCosts', () => {
  it('should total the settled order from its settlement fees, and packaging from the rates', async () => {
    const totals = await loadVariableCosts(testDb.db, adminA, range);

    expect(totals.platformFee).toEqual({ value: 150_000, estimated: 0 });
    expect(totals.transactionFee).toEqual({ value: 30_000, estimated: 0 });
    expect(totals.shipping).toEqual({ value: 20_000, estimated: 0 });
    expect(totals.withheldTax).toEqual({ value: 5_000, estimated: 0 });
    expect(totals.packaging).toEqual({ value: 5_000, estimated: 5_000 });
  });

  it('should report cost of goods as no cost when the order has no sale stock', async () => {
    const totals = await loadVariableCosts(testDb.db, adminA, range);

    expect(totals.costOfGoods).toEqual({ value: null, reason: 'noCost' });
  });

  it('should total cost of goods from the lot cost of the units sold', async () => {
    await testDb.client.exec('reset role;');
    await testDb.db.insert(stockLocation).values({
      businessId: 'biz-a',
      name: 'Default',
      isDefault: true,
    });
    const [location] = await testDb.db
      .select()
      .from(stockLocation)
      .where(eq(stockLocation.businessId, 'biz-a'));
    await testDb.db.insert(product).values({
      id: '00000000-0000-4000-8000-0000000000f0',
      businessId: 'biz-a',
      name: 'Sua me va be',
    });
    await testDb.db.insert(sku).values({
      id: '00000000-0000-4000-8000-0000000000f1',
      businessId: 'biz-a',
      productId: '00000000-0000-4000-8000-0000000000f0',
      code: 'SUA-01',
      unit: 'hop',
    });
    const [line] = await testDb.db
      .select()
      .from(orderLine)
      .where(eq(orderLine.businessId, 'biz-a'));
    await testDb.db.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId: '00000000-0000-4000-8000-0000000000f1',
      locationId: location.id,
      orderLineId: line.id,
      movementType: 'sale',
      quantity: -1,
      effectiveDate: '2026-12-05',
      createdBy: 'user-a',
      value: 500_000,
    });

    await testDb.actAsApp();

    const totals = await loadVariableCosts(testDb.db, adminA, range);

    expect(totals.costOfGoods).toEqual({ value: 500_000, estimated: 0 });
  });
});
