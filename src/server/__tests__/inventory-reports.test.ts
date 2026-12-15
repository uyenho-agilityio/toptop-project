// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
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
import { InventoryItemError } from '../inventory-items';
import { listMovementHistory, listStockReport } from '../inventory-reports';

// The Reports tab (T-75, spec m3-inventory). Figures are worked out by hand for the rows seeded here.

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

// One ledger line; a negative quantity is an outflow, a count line marks the item as counted.
const addLine = (
  skuId: string,
  movementType: string,
  quantity: number,
  daysAgo: number,
  businessId = 'biz-a',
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
        movementType,
        quantity,
        effectiveDate: dayOffset(daysAgo),
        createdBy: businessId === 'biz-a' ? 'user-a' : 'user-b',
      });
    },
  );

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

describe('listStockReport: low, out and slow-moving lists', () => {
  it('should list an item in stock at or below its reorder level as low stock', async () => {
    const low = await seedItem('LO-01', { manualReorderLevel: 4 });
    await addLine(low, 'count', 3, 60);
    const fine = await seedItem('LO-02', { manualReorderLevel: 4 });
    await addLine(fine, 'count', 9, 60);

    const { rows } = await listStockReport(testDb.db, adminA, {
      section: 'low',
      windowDays: 30,
      page: 1,
      pageSize: 15,
    });

    expect(rows.map(row => row.skuId)).toEqual([low]);
    expect(rows[0]).toMatchObject({ stock: 3, reorderPoint: 4 });
  });

  it('should list a counted item with zero shown stock as out of stock', async () => {
    const out = await seedItem('OU-01');
    await addLine(out, 'count', 0, 60);
    const notCounted = await seedItem('OU-02');

    const { rows } = await listStockReport(testDb.db, adminA, {
      section: 'out',
      windowDays: 30,
      page: 1,
      pageSize: 15,
    });

    expect(rows.map(row => row.skuId)).toEqual([out]);
    expect(rows.map(row => row.skuId)).not.toContain(notCounted);
  });

  it('should list an item in stock with no sale in the window as slow-moving', async () => {
    const slow = await seedItem('SL-01');
    await addLine(slow, 'count', 5, 90);
    const selling = await seedItem('SL-02');
    await addLine(selling, 'count', 5, 90);
    await addLine(selling, 'sale', -1, 2);

    const { rows } = await listStockReport(testDb.db, adminA, {
      section: 'slow',
      windowDays: 30,
      page: 1,
      pageSize: 15,
    });

    expect(rows.map(row => row.skuId)).toEqual([slow]);
    expect(rows[0].lastSaleDate).toBeNull();
  });

  it('should refuse a member without the inventory permission', async () => {
    await expect(
      listStockReport(testDb.db, userD, {
        section: 'low',
        windowDays: 30,
        page: 1,
        pageSize: 15,
      }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });

  it('should allow a member with view access', async () => {
    const out = await seedItem('OU-03');
    await addLine(out, 'count', 0, 60);

    const { rows } = await listStockReport(testDb.db, userE, {
      section: 'out',
      windowDays: 30,
      page: 1,
      pageSize: 15,
    });

    expect(rows).toHaveLength(1);
  });
});

describe('listMovementHistory', () => {
  it('should list the movements of every item, newest first', async () => {
    const a = await seedItem('MH-01');
    const b = await seedItem('MH-02');
    await addLine(a, 'receipt', 5, 10);
    await addLine(b, 'receipt', 7, 1);

    const history = await listMovementHistory(testDb.db, adminA, {
      pageSize: 15,
      page: 1,
    });

    expect(history.paging.total).toBe(2);
    expect(history.rows.map(row => row.quantity)).toEqual([7, 5]);
  });

  it('should filter by movement type', async () => {
    const a = await seedItem('MH-03');
    await addLine(a, 'receipt', 5, 10);
    await addLine(a, 'sale', -2, 3);

    const history = await listMovementHistory(testDb.db, adminA, {
      page: 1,
      pageSize: 15,
      type: 'sale',
    });

    expect(history.rows.map(row => row.movementType)).toEqual(['sale']);
  });

  it('should filter by the effective date range, both ends included', async () => {
    const a = await seedItem('MH-04');
    await addLine(a, 'receipt', 1, 20);
    await addLine(a, 'receipt', 2, 10);
    await addLine(a, 'receipt', 3, 2);

    const history = await listMovementHistory(testDb.db, adminA, {
      page: 1,
      pageSize: 15,
      from: dayOffset(12),
      to: dayOffset(5),
    });

    expect(history.rows.map(row => row.quantity)).toEqual([2]);
  });

  it('should filter by item name or code', async () => {
    const a = await seedItem('AO-SO-MI');
    const b = await seedItem('QU-AN-01');
    await addLine(a, 'receipt', 1, 3);
    await addLine(b, 'receipt', 2, 3);

    const history = await listMovementHistory(testDb.db, adminA, {
      page: 1,
      pageSize: 15,
      q: 'so-mi',
    });

    expect(history.rows.map(row => row.code)).toEqual(['AO-SO-MI']);
  });

  it('should page the rows and keep the total', async () => {
    const a = await seedItem('MH-05');
    for (let day = 1; day <= 21; day += 1) {
      await addLine(a, 'receipt', 1, day);
    }

    const second = await listMovementHistory(testDb.db, adminA, {
      pageSize: 20,
      page: 2,
    });

    expect(second.paging.total).toBe(21);
    expect(second.rows).toHaveLength(1);
    expect(second.paging.page).toBe(2);
  });

  it('should not include another Business movements', async () => {
    const a = await seedItem('MH-06');
    await addLine(a, 'receipt', 1, 3);
    const other = await seedItem('B-02', {}, 'biz-b');
    await addLine(other, 'receipt', 9, 3, 'biz-b');

    const history = await listMovementHistory(testDb.db, adminA, {
      pageSize: 15,
      page: 1,
    });

    expect(history.paging.total).toBe(1);
  });

  it('should refuse a member without the inventory permission', async () => {
    await expect(
      listMovementHistory(testDb.db, userD, { pageSize: 15, page: 1 }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });
});
