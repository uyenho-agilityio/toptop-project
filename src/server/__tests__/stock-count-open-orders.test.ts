// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
  stockLocation,
  stockMovement,
  user,
} from '../database/tables';
import { postManualMovement, stockFor } from '../stock-movements';

// A stock count is a checkpoint (T-73, spec m3-inventory Q-STK-4): orders not yet shipped at
// the count still deduct from the counted figure; shipped orders do not. Figures by hand:
// shelf count 10, one open order of 2 units gives 8; one shipped order of 2 units gives 10.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const SKU_ID = '00000000-0000-4000-8000-0000000000c1';
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000c0';

let testDb: TestDb;
let shopA = '';

// A sale of 2 units from an order with the given status, as the import would store it.
const seedSale = async (status: string, platformOrderId: string) => {
  await testDb.client.exec('reset role;');
  const [order] = await testDb.db
    .insert(salesOrder)
    .values({
      outcome: 'valid',
      businessId: 'biz-a',
      shopId: shopA,
      platformOrderId,
      orderTime: new Date('2026-12-01T02:00:00.000Z'),
      status,
      sourceCode: 'import_file',
    })
    .returning({ id: salesOrder.id });
  const [line] = await testDb.db
    .insert(orderLine)
    .values({
      businessId: 'biz-a',
      salesOrderId: order.id,
      lineNo: 1,
      sku: '9000000101',
      quantity: 2,
      unitPrice: 100000,
      sourceCode: 'import_file',
    })
    .returning({ id: orderLine.id });
  const [location] = await testDb.db
    .select({ id: stockLocation.id })
    .from(stockLocation);
  await testDb.db.insert(stockMovement).values({
    businessId: 'biz-a',
    skuId: SKU_ID,
    locationId: location.id,
    orderLineId: line.id,
    movementType: 'sale',
    quantity: -2,
    effectiveDate: '2026-12-01',
    createdBy: 'user-a',
  });
  await testDb.actAsApp();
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
    truncate stock_return, stock_movement, stock_location, sku, product, order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'Minh',
    email: 'minh@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  await testDb.db.insert(stockLocation).values({
    businessId: 'biz-a',
    name: 'Default',
    isDefault: true,
  });
  await testDb.db.insert(product).values({
    id: PRODUCT_ID,
    businessId: 'biz-a',
    name: 'Ao so mi',
  });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
  });
  await testDb.actAsApp();
});

describe('postManualMovement: a count with orders', () => {
  it('should deduct an open order from the counted figure: 10 counted, 2 open gives 8', async () => {
    await seedSale('to_ship', 'FAKE-6001');

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 10,
      effectiveDate: '2026-12-02',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(8);
  });

  it('should not deduct a shipped order again: 10 counted, 2 shipped gives 10', async () => {
    await seedSale('completed', 'FAKE-6002');

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 10,
      effectiveDate: '2026-12-02',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(10);
  });
});
