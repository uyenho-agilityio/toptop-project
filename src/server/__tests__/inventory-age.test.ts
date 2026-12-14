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
import { listStockAge } from '../inventory-age';

// Stock age report (T-75, spec m3-inventory Q-ANL-2, AC3). Days are relative to today, so the
// seeded receipts sit well inside their bands.

let testDb: TestDb;
const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userE = { businessId: 'biz-a', userId: 'user-e' };
const userD = { businessId: 'biz-a', userId: 'user-d' };
const PAGE = { page: 1, pageSize: 15 };
const DAY_MS = 24 * 60 * 60 * 1000;
const dayOffset = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

const seedItem = (code: string, businessId = 'biz-a'): Promise<string> =>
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
        })
        .returning({ id: sku.id });
      return item.id;
    },
  );

// One ledger line of an item on a given day; a negative quantity is an outflow.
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

describe('listStockAge', () => {
  it('should group each item stock into the three age bands', async () => {
    const a = await seedItem('AO-01');
    await addLine(a, 'receipt', 10, 5);
    await addLine(a, 'receipt', 4, 60);
    await addLine(a, 'receipt', 2, 120);

    const report = await listStockAge(testDb.db, adminA, PAGE);

    expect(report.rows).toEqual([
      expect.objectContaining({
        skuId: a,
        age: { under30: 10, from30to90: 4, over90: 2 },
      }),
    ]);
    expect(report.totals).toEqual({ under30: 10, from30to90: 4, over90: 2 });
  });

  it('should count the oldest stock as sold first', async () => {
    const a = await seedItem('AO-02');
    await addLine(a, 'receipt', 4, 120);
    await addLine(a, 'receipt', 6, 5);
    await addLine(a, 'sale', -4, 2);

    const report = await listStockAge(testDb.db, adminA, PAGE);

    expect(report.totals).toEqual({ under30: 6, from30to90: 0, over90: 0 });
  });

  it('should leave out an item with no stock left', async () => {
    const a = await seedItem('AO-03');
    await addLine(a, 'receipt', 3, 40);
    await addLine(a, 'sale', -3, 1);

    const report = await listStockAge(testDb.db, adminA, PAGE);

    expect(report.rows).toEqual([]);
  });

  it('should not include another Business items', async () => {
    const a = await seedItem('AO-04');
    await addLine(a, 'receipt', 5, 5);
    const other = await seedItem('B-01', 'biz-b');
    await addLine(other, 'receipt', 9, 5, 'biz-b');

    const report = await listStockAge(testDb.db, adminA, PAGE);

    expect(report.totals.under30).toBe(5);
    expect(report.rows.map(row => row.skuId)).toEqual([a]);
  });

  it('should refuse a member without the inventory permission', async () => {
    await expect(listStockAge(testDb.db, userD, PAGE)).rejects.toBeInstanceOf(
      InventoryItemError,
    );
  });

  it('should allow a member with view access to the inventory', async () => {
    const a = await seedItem('AO-05');
    await addLine(a, 'receipt', 1, 5);

    const report = await listStockAge(testDb.db, userE, PAGE);

    expect(report.totals.under30).toBe(1);
  });
});
