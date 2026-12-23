// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { threshold } from '../database/tables';

// Row-level security on the thresholds (T-52, spec Q-FND-2, Q-SEC-1). A Business reads and
// writes only its own thresholds.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate threshold, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(threshold).values([
    { businessId: 'biz-a', slowMinOrders: 4 },
    { businessId: 'biz-b', slowMinOrders: 9 },
  ]);
  await testDb.actAsApp();
});

describe('threshold row-level security', () => {
  it('should return only the own Business thresholds, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(threshold),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
    expect(rows[0].slowMinOrders).toBe(4);
  });

  it('should refuse to write thresholds for another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.insert(threshold).values({ businessId: 'biz-b', slowMinOrders: 1 }),
      ),
    ).rejects.toThrow();
  });
});
