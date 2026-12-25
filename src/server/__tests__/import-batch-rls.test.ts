// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { importBatch, salesOrder, shop } from '../database/tables';

// Row-level security, composite foreign keys and grants on the import tables
// (spec m2-import-entry.md, Security baseline): a Business sees and writes only its
// own batches and rows, and an import row can point only at a batch of its own
// Business. The app role can insert and read a batch, never change or delete one.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

let shopA = '';
let shopB = '';
let batchA = '';

const batch = (businessId: string, shopId: string, userId: string) => ({
  businessId,
  shopId,
  fileKind: 'tiktok_shop_orders',
  fileName: 'orders-fake.csv',
  fileSize: 1024,
  totalRows: 2,
  newRows: 2,
  updatedRows: 0,
  unchangedRows: 0,
  status: 'completed',
  importedBy: userId,
});

const orderOf = (
  businessId: string,
  shopId: string,
  importId: string,
  platformOrderId: string,
) => ({
  businessId,
  shopId,
  platformOrderId,
  orderTime: new Date('2026-12-01T02:00:00Z'),
  status: 'completed',
  sourceCode: 'import_file',
  importId,
  outcome: 'valid',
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
    truncate import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);

  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(
    s => s.businessId === 'biz-a' && s.name === 'A TikTok',
  )!.id;
  shopB = shops.find(s => s.businessId === 'biz-b')!.id;
  const [a] = await testDb.db
    .insert(importBatch)
    .values(batch('biz-a', shopA, 'user-a'))
    .returning({ id: importBatch.id });
  await testDb.db.insert(importBatch).values(batch('biz-b', shopB, 'user-b'));
  batchA = a.id;

  await testDb.actAsApp();
});

describe('import_batch row-level security', () => {
  it('should return only the own Business batches, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(importBatch),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-b']);
  });

  it('should reject a batch written into another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(importBatch).values(batch('biz-a', shopA, 'user-b')),
      ),
    ).rejects.toThrow();
  });

  it('should reject a batch that names another Business shop', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.insert(importBatch).values(batch('biz-a', shopB, 'user-a')),
      ),
    ).rejects.toThrow();
  });
});

describe('import_batch period columns', () => {
  it('should store the period of a batch in the own Business', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.insert(importBatch).values({
        ...batch('biz-a', shopA, 'user-a'),
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
      }),
    );

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          periodStart: importBatch.periodStart,
          periodEnd: importBatch.periodEnd,
        })
        .from(importBatch)
        .where(eq(importBatch.periodEnd, '2026-12-31')),
    );

    expect(rows).toEqual([
      { periodStart: '2026-12-01', periodEnd: '2026-12-31' },
    ]);
  });

  it('should keep a batch with no period as null, with no backfill', async () => {
    const [row] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          periodStart: importBatch.periodStart,
          periodEnd: importBatch.periodEnd,
        })
        .from(importBatch)
        .where(eq(importBatch.id, batchA)),
    );

    expect(row).toEqual({ periodStart: null, periodEnd: null });
  });
});

describe('import_batch append-only grants', () => {
  it('should reject an update of a batch', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx
          .update(importBatch)
          .set({ newRows: 0 })
          .where(eq(importBatch.id, batchA)),
      ),
    ).rejects.toThrow();
  });

  it('should reject a delete of a batch', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.delete(importBatch).where(eq(importBatch.id, batchA)),
      ),
    ).rejects.toThrow();
  });
});

describe('import rows and their batch', () => {
  it('should accept an order that points at a batch of its own Business', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .insert(salesOrder)
        .values(orderOf('biz-a', shopA, batchA, 'ORDER-A-1')),
    );

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(salesOrder),
    );
    expect(rows.map(row => row.importId)).toEqual([batchA]);
  });

  it('should reject an order of one Business that points at another Business batch', async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx
          .insert(salesOrder)
          .values(orderOf('biz-b', shopB, batchA, 'ORDER-B-1')),
      ),
    ).rejects.toThrow();
  });

  it('should not show another Business orders that point at its batch', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .insert(salesOrder)
        .values(orderOf('biz-a', shopA, batchA, 'ORDER-A-2')),
    );

    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(salesOrder),
    );
    expect(rows).toEqual([]);
  });
});
