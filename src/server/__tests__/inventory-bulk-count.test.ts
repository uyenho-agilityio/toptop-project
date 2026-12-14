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
  user,
} from '../database/tables';
import { postBulkOpeningCount } from '../inventory-bulk-count';
import { InventoryItemError, ledgerOf } from '../inventory-items';

// Bulk entry of opening stock for items never counted (T-74, spec m3-inventory Q-STK-7).

let testDb: TestDb;
const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userE = { businessId: 'biz-a', userId: 'user-e' };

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

describe('postBulkOpeningCount', () => {
  it('should post one count for each item never counted, with its figure', async () => {
    const a = await seedItem('BK-01');
    const b = await seedItem('BK-02');

    const result = await postBulkOpeningCount(testDb.db, adminA, {
      lines: [
        { skuId: a, quantity: 7 },
        { skuId: b, quantity: 0 },
      ],
    });

    expect(result).toEqual({ posted: 2, skipped: 0 });
    const ledger = await withBusiness(testDb.db, adminA, ctx =>
      ledgerOf(ctx, [a, b]),
    );
    expect(ledger.get(a)).toMatchObject({ total: 7, counted: true });
    expect(ledger.get(b)).toMatchObject({ total: 0, counted: true });
  });

  it('should skip an item whose opening stock is already entered', async () => {
    const a = await seedItem('BK-03');
    await postBulkOpeningCount(testDb.db, adminA, {
      lines: [{ skuId: a, quantity: 3 }],
    });

    const result = await postBulkOpeningCount(testDb.db, adminA, {
      lines: [{ skuId: a, quantity: 50 }],
    });

    expect(result).toEqual({ posted: 0, skipped: 1 });
    const ledger = await withBusiness(testDb.db, adminA, ctx =>
      ledgerOf(ctx, [a]),
    );
    expect(ledger.get(a)?.total).toBe(3);
  });

  it('should refuse a User, who cannot enter stock', async () => {
    const a = await seedItem('BK-04');

    await expect(
      postBulkOpeningCount(testDb.db, userE, {
        lines: [{ skuId: a, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });

  it('should refuse an item of another Business', async () => {
    const theirs = await seedItem('BK-05', {}, 'biz-b');

    await expect(
      postBulkOpeningCount(testDb.db, adminA, {
        lines: [{ skuId: theirs, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(InventoryItemError);
    const ledger = await withBusiness(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      ctx => ledgerOf(ctx, [theirs]),
    );
    expect(ledger.get(theirs)?.counted ?? false).toBe(false);
  });

  it('should save no line when one item of the entry is another Business', async () => {
    const mine = await seedItem('BK-06');
    const theirs = await seedItem('BK-07', {}, 'biz-b');

    await expect(
      postBulkOpeningCount(testDb.db, adminA, {
        lines: [
          { skuId: mine, quantity: 4 },
          { skuId: theirs, quantity: 1 },
        ],
      }),
    ).rejects.toBeInstanceOf(InventoryItemError);
    const ledger = await withBusiness(testDb.db, adminA, ctx =>
      ledgerOf(ctx, [mine]),
    );
    expect(ledger.get(mine)?.counted ?? false).toBe(false);
  });

  it('should count an item once when two entries for it run at the same time', async () => {
    const item = await seedItem('BK-08');

    const [first, second] = await Promise.all([
      postBulkOpeningCount(testDb.db, adminA, {
        lines: [{ skuId: item, quantity: 4 }],
      }),
      postBulkOpeningCount(testDb.db, adminA, {
        lines: [{ skuId: item, quantity: 9 }],
      }),
    ]);

    expect(first.posted + second.posted).toBe(1);
    expect(first.skipped + second.skipped).toBe(1);
    const ledger = await withBusiness(testDb.db, adminA, ctx =>
      ledgerOf(ctx, [item]),
    );
    expect([4, 9]).toContain(ledger.get(item)?.total);
    expect(ledger.get(item)?.counted).toBe(true);
  });
});
