// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { dataChangeLog } from '../database/tables';

// Row-level security and append-only grants on `data_change_log` (T-08, Q-LOG-2).
// These run as the app role, so the database is what is tested here.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const entry = (businessId: string, userId: string) => ({
  businessId,
  actorUserId: userId,
  action: 'invitation.created',
  recordType: 'invitation',
  recordId: 'invite-x',
  before: null,
  after: { email: 'x@example.com' },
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
    truncate data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
  await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.insert(dataChangeLog).values(entry('biz-a', 'user-a')),
  );
});

describe('data_change_log row-level security', () => {
  it('should return only the own Business entries, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );

    expect(rows).toEqual([]);
  });

  it('should return the own Business entries to its Admin', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
  });

  it('should reject an entry written into another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(dataChangeLog).values(entry('biz-a', 'user-b')),
      ),
    ).rejects.toThrow();
  });
});

describe('data_change_log append-only grants', () => {
  it('should reject an update of an entry', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx
          .update(dataChangeLog)
          .set({ action: 'changed' })
          .where(eq(dataChangeLog.businessId, 'biz-a')),
      ),
    ).rejects.toThrow();
  });

  it('should reject a delete of an entry', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.delete(dataChangeLog).where(eq(dataChangeLog.businessId, 'biz-a')),
      ),
    ).rejects.toThrow();
  });
});
