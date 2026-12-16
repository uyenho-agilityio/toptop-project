// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  listing,
  listingComponent,
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
} from '../database/tables';
import { InventoryItemError } from '../inventory-items';
import { getReorderPoint } from '../reorder-point';

// Reorder point (T-69, spec m3-inventory Q-ROP-1 to Q-ROP-4). Expected values are worked
// out by hand: units sold ÷ days × lead time + safety stock, rounded up.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const DAY_MS = 24 * 60 * 60 * 1000;

let shopA = '';
let itemId = '';

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

// Seeds one item with lead time 5 days and safety stock 4, and one linked platform product.
const seedItem = () =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: 'Ao so mi' })
      .returning({ id: product.id });
    const [item] = await tx
      .insert(sku)
      .values({
        businessId,
        productId: created.id,
        code: 'AO-01',
        unit: 'cai',
        status: 'active',
        leadTimeDays: 5,
        safetyStock: 4,
      })
      .returning({ id: sku.id });
    const [link] = await tx
      .insert(listing)
      .values({
        businessId,
        shopId: shopA,
        platformSkuId: 'PLATFORM-30',
        name: 'Ao so mi',
        status: 'linked',
      })
      .returning({ id: listing.id });
    await tx.insert(listingComponent).values({
      businessId,
      listingId: link.id,
      skuId: item.id,
      quantity: 1,
    });
    return item.id;
  });

// One order with one line; `platformSku` is the platform product the line is for.
const addOrder = (
  platformOrderId: string,
  status: string,
  orderTime: Date,
  quantity: number,
  platformSku = 'PLATFORM-30',
) =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [order] = await tx
      .insert(salesOrder)
      .values({
        outcome: 'valid',
        businessId,
        shopId: shopA,
        platformOrderId,
        orderTime,
        status,
        sourceCode: 'import_file',
      })
      .returning({ id: salesOrder.id });
    await tx.insert(orderLine).values({
      businessId,
      salesOrderId: order.id,
      lineNo: 1,
      sku: platformSku,
      quantity,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    });
  });

const setItem = (values: Partial<typeof sku.$inferInsert>) =>
  withBusiness(testDb.db, adminA, async ({ tx }) => {
    await tx.update(sku).set(values).where(eq(sku.id, itemId));
  });

const figure = (windowDays = 30) =>
  getReorderPoint(testDb.db, adminA, itemId, { windowDays });

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  itemId = await seedItem();
  await testDb.actAsApp();
});

describe('getReorderPoint: the figure', () => {
  it('should add lead time and safety stock to the average units sold per day', async () => {
    // 90 units in 30 days is 3 a day; 3 × 5 days = 15; + 4 safety stock = 19.
    await addOrder('ORDER-1', 'completed', new Date(), 90);

    const view = await figure();

    expect(view.unitsSold).toBe(90);
    expect(view.value).toBe(19);
    expect(view.missing).toEqual([]);
  });

  it('should not count cancelled orders', async () => {
    await addOrder('ORDER-1', 'completed', new Date(), 90);
    await addOrder('ORDER-2', 'cancelled', new Date(), 30);

    const view = await figure();

    expect(view.unitsSold).toBe(90);
    expect(view.value).toBe(19);
  });

  it('should count returned orders as sold', async () => {
    // 120 units in 30 days is 4 a day; 4 × 5 days = 20; + 4 safety stock = 24.
    await addOrder('ORDER-1', 'completed', new Date(), 90);
    await addOrder('ORDER-2', 'returned', new Date(), 30);

    const view = await figure();

    expect(view.value).toBe(24);
  });

  it('should ignore platform products that are not linked', async () => {
    await addOrder('ORDER-1', 'completed', new Date(), 90);
    await addOrder('ORDER-2', 'completed', new Date(), 50, 'PLATFORM-PENDING');

    const view = await figure();

    expect(view.unitsSold).toBe(90);
    expect(view.value).toBe(19);
  });

  it('should include today and the window days before it, but not the day before the window', async () => {
    // 7-day window: today and the six days before it count; 7 days ago does not.
    // 14 units in 7 days is 2 a day; 2 × 5 days = 10; + 4 safety stock = 14.
    await addOrder('ORDER-1', 'completed', daysAgo(6), 14);
    await addOrder('ORDER-2', 'completed', daysAgo(7), 70);

    const view = await figure(7);

    expect(view.unitsSold).toBe(14);
    expect(view.value).toBe(14);
  });
});

describe('getReorderPoint: manual level and missing inputs', () => {
  it('should show the manual reorder level instead of the calculated point', async () => {
    await addOrder('ORDER-1', 'completed', new Date(), 90);
    await setItem({ manualReorderLevel: 40 });

    const view = await figure();

    expect(view.value).toBe(40);
    expect(view.manual).toBe(true);
    expect(view.calculated).toBe(19);
  });

  it('should give no figure and name the lead time when it is missing', async () => {
    await setItem({ leadTimeDays: null });
    await addOrder('ORDER-1', 'completed', new Date(), 90);

    const view = await figure();

    expect(view.value).toBeNull();
    expect(view.missing).toEqual(['leadTime']);
  });

  it('should bring back the calculated point when the manual level is cleared', async () => {
    await addOrder('ORDER-1', 'completed', new Date(), 90);
    await setItem({ manualReorderLevel: 40 });
    await setItem({ manualReorderLevel: null });

    const view = await figure();

    expect(view.manual).toBe(false);
    expect(view.value).toBe(19);
    expect(view.calculated).toBe(19);
  });

  it('should name no missing input when a manual level is set, even without a lead time', async () => {
    await setItem({ leadTimeDays: null, manualReorderLevel: 40 });

    const view = await figure();

    expect(view.value).toBe(40);
    expect(view.missing).toEqual([]);
  });
});

describe('getReorderPoint: another Business', () => {
  it('should answer not found for an item of another Business, even for its Admin', async () => {
    // Seeded as the owner, before the app role runs: an item of Business B.
    await testDb.client.exec('reset role;');
    const [productB] = await testDb.db
      .insert(product)
      .values({ businessId: 'biz-b', name: 'Ao B' })
      .returning({ id: product.id });
    const [itemB] = await testDb.db
      .insert(sku)
      .values({
        businessId: 'biz-b',
        productId: productB.id,
        code: 'AO-B',
        unit: 'cai',
        status: 'active',
        leadTimeDays: 5,
      })
      .returning({ id: sku.id });
    await testDb.actAsApp();

    const error = await getReorderPoint(testDb.db, adminA, itemB.id, {
      windowDays: 30,
    }).catch(caught => caught);

    expect(error).toBeInstanceOf(InventoryItemError);
    expect(error.status).toBe(404);
  });
});
