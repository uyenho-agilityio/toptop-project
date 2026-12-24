// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  claim,
  claimWindow,
  dataChangeLog,
  salesOrder,
  shop,
} from '../database/tables';

// Row-level security and the data the claim tables need (T-143, spec Q-FND-2, Q-CLM-2, Q-CLM-3).
// A Business reads and writes only its own claim windows and claims; the change log accepts the
// new `claim` record type. Fake data only.

let testDb: TestDb;
let orderBId = '';
let orderB2Id = '';

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const insertOrder = async (businessId: string, platformOrderId: string) => {
  const shopRow = (await testDb.db.select().from(shop)).find(
    s => s.businessId === businessId,
  )!;
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId,
      shopId: shopRow.id,
      platformOrderId,
      orderTime: new Date('2026-12-01T02:00:00Z'),
      status: 'returned',
      outcome: 'return_refund',
      sourceCode: 'import_file',
    })
    .returning();
  return row;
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
    truncate claim, claim_window, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(claimWindow).values([
    { businessId: 'biz-a', platformCode: 'tiktok_shop', hours: 48 },
    { businessId: 'biz-b', platformCode: 'tiktok_shop', hours: 12 },
  ]);
  orderBId = (await insertOrder('biz-b', 'FAKE-CLM-B')).id;
  orderB2Id = (await insertOrder('biz-b', 'FAKE-CLM-B2')).id;
  await testDb.db.insert(claim).values({
    businessId: 'biz-b',
    salesOrderId: orderBId,
    claimedAt: new Date('2026-12-02T00:00:00Z'),
    claimedBy: 'user-b',
  });
  await testDb.actAsApp();
});

describe('claim row-level security', () => {
  it('should return only the own Business claim windows', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(claimWindow),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
    expect(rows[0].hours).toBe(48);
  });

  it('should refuse to write a claim window for another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx
          .insert(claimWindow)
          .values({ businessId: 'biz-b', platformCode: 'shopee', hours: 24 }),
      ),
    ).rejects.toThrow();
  });

  it('should return no claim of another Business', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(claim),
    );

    expect(rows).toEqual([]);
  });

  it('should refuse a claim on an order of another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.insert(claim).values({
          businessId: 'biz-a',
          salesOrderId: orderB2Id,
          claimedAt: new Date(),
          claimedBy: 'user-a',
        }),
      ),
    ).rejects.toThrow();
  });

  it('should accept the claim record type in the change log', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.insert(dataChangeLog).values({
        businessId: 'biz-a',
        actorUserId: 'user-a',
        action: 'claim.mark',
        recordType: 'claim',
        recordId: 'FAKE-CLM-A',
      }),
    );

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(rows.map(row => row.recordType)).toEqual(['claim']);
  });

  it('should return only the caller Business windows for another tenant', async () => {
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(claimWindow),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-b']);
  });

  it('should force row-level security on both claim tables', async () => {
    await testDb.client.exec('reset role;');
    const { rows } = await testDb.client.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class
       where relname in ('claim', 'claim_window') order by relname`,
    );
    await testDb.actAsApp();

    expect(rows).toEqual([
      { relname: 'claim', relrowsecurity: true, relforcerowsecurity: true },
      {
        relname: 'claim_window',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
    ]);
  });
});
