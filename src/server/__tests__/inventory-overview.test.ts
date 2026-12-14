// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { sql } from 'drizzle-orm';
import { withBusiness } from '../database/scope';
import {
  member,
  memberPermission,
  product,
  sku,
  stockMovement,
  user,
} from '../database/tables';
import { defaultLocationId } from '../stock-movements';
import { listInventoryOverview } from '../inventory-overview';
import { InventoryItemError, listInventoryItems } from '../inventory-items';

// The Inventory overview (T-74, spec m3-inventory, Q-STK-7, P-STK-1, Q-PERM-1, Q-ANL-2).
// Figures are worked out by hand for the rows seeded here.

let testDb: TestDb;
const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userE = { businessId: 'biz-a', userId: 'user-e' };
const userD = { businessId: 'biz-a', userId: 'user-d' };
const DAY_MS = 24 * 60 * 60 * 1000;
const dayOffset = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

const seedItem = (
  code: string,
  values: Partial<typeof sku.$inferInsert> = {},
  businessId = 'biz-a',
): Promise<string> =>
  withBusiness(
    testDb.db,
    { businessId, userId: businessId === 'biz-a' ? 'user-a' : 'user-b' },
    async ctx => {
      const [created] = await ctx.tx
        .insert(product)
        .values({ businessId, name: `Product ${code}` })
        .returning({ id: product.id });
      const [item] = await ctx.tx
        .insert(sku)
        .values({
          businessId,
          productId: created.id,
          code,
          unit: 'cai',
          status: 'active',
          stockValue: 0,
          ...values,
        })
        .returning({ id: sku.id });
      return item.id;
    },
  );

// Opening stock: a count line (marks the item as counted).
const setStock = (
  skuId: string,
  quantity: number,
  businessId = 'biz-a',
  value = 0,
) =>
  withBusiness(
    testDb.db,
    { businessId, userId: businessId === 'biz-a' ? 'user-a' : 'user-b' },
    async ctx => {
      const locationId = await defaultLocationId(ctx);
      await ctx.tx.insert(stockMovement).values({
        businessId,
        skuId,
        locationId,
        movementType: 'count',
        quantity,
        effectiveDate: dayOffset(60),
        createdBy: businessId === 'biz-a' ? 'user-a' : 'user-b',
      });
      await ctx.tx
        .update(sku)
        .set({ stockValue: value })
        .where(sql`${sku.id} = ${skuId}`);
    },
  );

// A sale of an item on a given day (negative quantity, as the ledger keeps it).
const addSale = (skuId: string, quantity: number, daysAgo: number) =>
  withBusiness(testDb.db, adminA, async ctx => {
    const locationId = await defaultLocationId(ctx);
    await ctx.tx.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId,
      locationId,
      movementType: 'sale',
      quantity: -quantity,
      effectiveDate: dayOffset(daysAgo),
      createdBy: 'user-a',
    });
  });

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user", supplier, purchase_record, purchase_record_line, sku_supplier, stock_movement, stock_location, stock_lot cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-d', name: 'User D', email: 'user-d@example.com' },
    { id: 'user-e', name: 'User E', email: 'user-e@example.com' },
  ]);
  await testDb.db.insert(member).values([
    { id: 'member-d', organizationId: 'biz-a', userId: 'user-d', role: 'user' },
    { id: 'member-e', organizationId: 'biz-a', userId: 'user-e', role: 'user' },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-e',
    moduleCode: 'inventory',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

describe('listInventoryOverview: the totals', () => {
  it('should count products, items and quantity over active items', async () => {
    const a = await seedItem('AO-01');
    const b = await seedItem('AO-02');
    await setStock(a, 4);
    await setStock(b, 6);
    await seedItem('AO-03', { status: 'inactive' });

    const overview = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    // The inactive item is left out of every figure.
    expect(overview.summary).toMatchObject({
      products: 2,
      items: 2,
      quantity: 10,
      notCounted: 0,
    });
  });

  it('should show a sold-beyond-stock item as 0 and count it separately', async () => {
    const item = await seedItem('AO-04');
    await setStock(item, 2, 'biz-a', 500);
    await addSale(item, 5, 1);

    const { summary } = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(summary).toMatchObject({
      quantity: 0,
      outOfStock: 1,
      beyondStockItems: 1,
      stockValue: 0,
    });
  });

  it('should count slow-moving items: in stock with no sale in the window', async () => {
    const sold = await seedItem('AO-05');
    const idle = await seedItem('AO-06');
    await setStock(sold, 5);
    await setStock(idle, 5);
    await addSale(sold, 1, 3);

    const { summary } = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(summary.slowMoving).toBe(1);
  });

  it('should count low stock at or below the manual reorder level', async () => {
    const item = await seedItem('AO-07', { manualReorderLevel: 5 });
    await setStock(item, 5);

    const { summary } = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(summary.lowStock).toBe(1);
  });
});

describe('listInventoryOverview: the bulk entry list', () => {
  it('should list the active items never counted, by name', async () => {
    const counted = await seedItem('AO-20');
    await setStock(counted, 1);
    const missing = await seedItem('AO-21');
    await seedItem('AO-22', { status: 'inactive' });

    const overview = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(overview.notCountedItems.map(item => item.skuId)).toEqual([missing]);
  });
});

describe('listInventoryOverview: never-counted items are not beyond stock', () => {
  it('should not count an item never counted as sold beyond stock', async () => {
    const item = await seedItem('AO-40');
    await addSale(item, 3, 1);

    const { summary } = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(summary.beyondStockItems).toBe(0);
    expect(summary.notCounted).toBe(1);
  });
});

describe('listInventoryOverview: who sees what', () => {
  it('should send the stock value to the Admin', async () => {
    const item = await seedItem('AO-08');
    await setStock(item, 3, 'biz-a', 900);

    const { summary } = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(summary.stockValue).toBe(900);
  });

  it('should send no stock value to a User without the Suppliers permission', async () => {
    const item = await seedItem('AO-09');
    await setStock(item, 3, 'biz-a', 900);

    const { summary } = await listInventoryOverview(testDb.db, userE, {
      windowDays: 30,
    });

    expect(summary.stockValue).toBeNull();
    expect(summary.quantity).toBe(3);
  });

  it('should refuse a User who has no Inventory permission', async () => {
    await seedItem('AO-10');

    await expect(
      listInventoryOverview(testDb.db, userD, { windowDays: 30 }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });

  it('should never count an item of another Business', async () => {
    const mine = await seedItem('AO-11');
    await setStock(mine, 2);
    const theirs = await seedItem('BO-01', {}, 'biz-b');
    await setStock(theirs, 99, 'biz-b');
    const theirsUncounted = await seedItem('BO-02', {}, 'biz-b');

    const overview = await listInventoryOverview(testDb.db, adminA, {
      windowDays: 30,
    });

    expect(overview.summary.quantity).toBe(2);
    expect(overview.summary.items).toBe(1);
    expect(overview.notCountedItems.map(item => item.skuId)).not.toContain(
      theirsUncounted,
    );
  });
});

describe('listInventoryItems: the items sold beyond stock filter', () => {
  it('should list only the items sold beyond their stock when beyond is set', async () => {
    const over = await seedItem('AO-30');
    await setStock(over, 1);
    await addSale(over, 4, 1);
    const fine = await seedItem('AO-31');
    await setStock(fine, 9);

    const page = await listInventoryItems(testDb.db, adminA, { beyond: true });

    expect(page.items.map(item => item.id)).toEqual([over]);
  });
});

describe('listInventoryItems: paging', () => {
  it('should return only the chosen page and the total of the whole list', async () => {
    for (let index = 0; index < 7; index++) {
      await seedItem(`PG-${index}`);
    }

    const page = await listInventoryItems(testDb.db, adminA, {
      page: 2,
      pageSize: 5,
    });

    expect(page.items).toHaveLength(2);
    expect(page.paging).toEqual({
      page: 2,
      pageSize: 5,
      pageCount: 2,
      total: 7,
      from: 6,
      to: 7,
    });
  });

  it('should default to the first page of 15 rows', async () => {
    await seedItem('PG-A');

    const page = await listInventoryItems(testDb.db, adminA, {});

    expect(page.paging).toMatchObject({ page: 1, pageSize: 15, total: 1 });
  });

  it('should count and page the never-counted items in SQL, across pages', async () => {
    for (let index = 0; index < 5; index++) {
      await seedItem(`NC-${index}`);
    }
    const counted = await seedItem('NC-COUNTED');
    await setStock(counted, 2);

    const page = await listInventoryItems(testDb.db, adminA, {
      noStock: true,
      pageSize: 2,
      page: 3,
    });

    expect(page.paging).toMatchObject({
      total: 5,
      page: 3,
      pageCount: 3,
      from: 5,
      to: 5,
    });
    expect(page.items).toHaveLength(1);
  });

  it('should show the first page when the page asked for is past the last one', async () => {
    await seedItem('PG-B');

    const page = await listInventoryItems(testDb.db, adminA, {
      page: 9,
      pageSize: 5,
    });

    expect(page.paging).toMatchObject({ page: 1, total: 1, from: 1, to: 1 });
    expect(page.items).toHaveLength(1);
  });
});
