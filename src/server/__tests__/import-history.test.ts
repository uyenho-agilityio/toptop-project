// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { importBatch, member, shop, user } from '../database/tables';
import { listImportHistory } from '../import-history';
import { invitationScopeFor } from '../invitations';

// The import history (T-38, spec m2-import-entry, Behavior "Duplicates and import
// history"): one row per completed import, newest first, 15 per page by default, Admin only,
// own Business only. Each row shows the time, file kind, shop, file, row counts and
// who imported.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

let shopA = '';
let shopB = '';
let shopA2 = '';

const batch = (
  overrides: Partial<typeof importBatch.$inferInsert> = {},
): typeof importBatch.$inferInsert => ({
  businessId: 'biz-a',
  shopId: shopA,
  fileKind: 'tiktok_shop_orders',
  fileName: 'orders-fake.csv',
  fileSize: 1024,
  sheet: null,
  totalRows: 3,
  newRows: 2,
  updatedRows: 1,
  unchangedRows: 0,
  status: 'completed',
  importedBy: 'user-a',
  createdAt: new Date('2026-12-03T03:00:00Z'),
  ...overrides,
});

// Seeds rows as the superuser, so RLS does not get in the way of the setup.
const seed = async (rows: (typeof importBatch.$inferInsert)[]) => {
  await testDb.client.exec('reset role;');
  await testDb.db.insert(importBatch).values(rows);
  await testDb.actAsApp();
};

const list = (page?: number, scope = adminA, pageSize?: number) =>
  listImportHistory(testDb.db, scope, { page, pageSize });

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  shopA2 = shops.find(row => row.name === 'A Shopee')!.id;
  shopB = shops.find(row => row.name === 'B TikTok')!.id;
  await testDb.actAsApp();
});

describe('listImportHistory', () => {
  it('should show the time, file kind, shop, file, row counts and who imported', async () => {
    await seed([batch()]);

    const page = await list();

    expect(page.batches).toEqual([
      {
        id: expect.any(String),
        createdAt: '2026-12-03T03:00:00.000Z',
        fileKind: 'tiktok_shop_orders',
        shopName: 'A TikTok',
        fileName: 'orders-fake.csv',
        totalRows: 3,
        newRows: 2,
        updatedRows: 1,
        unchangedRows: 0,
        importedByName: 'Admin A',
        importedByEmail: 'admin-a@example.com',
        period: null,
      },
    ]);
    expect(page.paging).toEqual({
      page: 1,
      pageSize: 15,
      pageCount: 1,
      total: 1,
      from: 1,
      to: 1,
    });
  });

  it('should show the period of each import, and a dash (null) for a batch before the period', async () => {
    await seed([
      batch({
        createdAt: new Date('2026-12-03T03:00:00Z'),
        periodStart: '2026-12-01',
        periodEnd: '2026-12-31',
      }),
      batch({ createdAt: new Date('2026-12-02T03:00:00Z') }),
    ]);

    const page = await list();

    expect(page.batches.map(row => row.period)).toEqual([
      { start: '2026-12-01', end: '2026-12-31' },
      null,
    ]);
  });

  it('should return the newest imports first', async () => {
    await seed([
      batch({
        fileName: 'old.csv',
        createdAt: new Date('2026-12-01T01:00:00Z'),
      }),
      batch({
        fileName: 'new.csv',
        createdAt: new Date('2026-12-03T01:00:00Z'),
      }),
      batch({
        fileName: 'mid.csv',
        createdAt: new Date('2026-12-02T01:00:00Z'),
      }),
    ]);

    const page = await list();

    expect(page.batches.map(row => row.fileName)).toEqual([
      'new.csv',
      'mid.csv',
      'old.csv',
    ]);
  });

  it('should return 15 imports per page by default and count the pages', async () => {
    const rows = Array.from({ length: 16 }, (_, index) =>
      batch({
        fileName: `file-${index}.csv`,
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)),
      }),
    );
    await seed(rows);

    const first = await list(1);
    const second = await list(2);

    expect(first.batches).toHaveLength(15);
    expect(first.paging).toMatchObject({ pageCount: 2, total: 16, to: 15 });
    expect(second.batches.map(row => row.fileName)).toEqual(['file-0.csv']);
    expect(second.paging).toMatchObject({ page: 2, from: 16, to: 16 });
  });

  it('should use the rows per page the footer asks for', async () => {
    const rows = Array.from({ length: 6 }, (_, index) =>
      batch({
        fileName: `five-${index}.csv`,
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)),
      }),
    );
    await seed(rows);

    const page = await list(2, adminA, 5);

    expect(page.batches.map(row => row.fileName)).toEqual(['five-0.csv']);
    expect(page.paging).toMatchObject({ pageSize: 5, pageCount: 2, page: 2 });
  });

  it('should show the imports of every shop of the Business, with each shop name', async () => {
    await seed([
      batch({ fileName: 'a.csv', shopId: shopA }),
      batch({
        fileName: 'b.csv',
        shopId: shopA2,
        createdAt: new Date('2026-12-03T04:00:00Z'),
      }),
    ]);

    const page = await list();

    expect(page.batches.map(row => row.shopName)).toEqual([
      'A Shopee',
      'A TikTok',
    ]);
  });

  it('should show only the own Business imports', async () => {
    await seed([
      batch(),
      batch({
        businessId: 'biz-b',
        shopId: shopB,
        importedBy: 'user-b',
        fileName: 'b-orders.csv',
      }),
    ]);

    const page = await list();

    expect(page.batches.map(row => row.fileName)).toEqual(['orders-fake.csv']);
  });

  it('should refuse a user who is not an Admin with HTTP 403', async () => {
    await seed([batch()]);

    await expect(list(1, userC)).rejects.toMatchObject({ status: 403 });
  });

  it('should show Business B its own imports only, while Business A imports exist', async () => {
    await seed([
      batch({ fileName: 'a-orders.csv' }),
      batch({
        businessId: 'biz-b',
        shopId: shopB,
        importedBy: 'user-b',
        fileName: 'b-orders.csv',
      }),
    ]);

    const page = await list(1, { businessId: 'biz-b', userId: 'user-b' });

    expect(page.batches.map(row => row.fileName)).toEqual(['b-orders.csv']);
    expect(page.batches[0].shopName).toBe('B TikTok');
  });

  it('should refuse a scope the caller is not a member of', async () => {
    await seed([batch()]);

    await expect(
      list(1, { businessId: 'biz-b', userId: 'user-a' }),
    ).rejects.toThrow('not a member of this Business');
  });

  it('should resolve the caller Business from its membership, then list only that Business', async () => {
    await seed([
      batch({ fileName: 'a-orders.csv' }),
      batch({
        businessId: 'biz-b',
        shopId: shopB,
        importedBy: 'user-b',
        fileName: 'b-orders.csv',
      }),
    ]);

    const scope = await invitationScopeFor(testDb.db, 'user-b');
    const page = await listImportHistory(testDb.db, scope);

    expect(scope).toEqual({ businessId: 'biz-b', userId: 'user-b' });
    expect(page.batches.map(row => row.fileName)).toEqual(['b-orders.csv']);
  });
});
