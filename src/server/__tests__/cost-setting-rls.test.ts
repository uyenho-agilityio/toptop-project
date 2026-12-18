// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { costSetting } from '../database/tables';

// Row-level security on the cost settings (T-26, spec Q-FND-2, Q-SEC-1).
// A Business reads and writes only its own rates.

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
    truncate cost_setting, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(costSetting).values([
    { businessId: 'biz-a', platform: 'tiktok_shop', totalRate: 0.21 },
    { businessId: 'biz-b', platform: 'tiktok_shop', totalRate: 0.15 },
  ]);
  await testDb.actAsApp();
});

describe('cost setting row-level security', () => {
  it('should return only the own Business rates, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(costSetting),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
    expect(rows[0].totalRate).toBe(0.21);
  });

  it('should refuse to write a rate for another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx
          .insert(costSetting)
          .values({ businessId: 'biz-b', platform: 'shopee', totalRate: 0.1 }),
      ),
    ).rejects.toThrow();
  });
});
