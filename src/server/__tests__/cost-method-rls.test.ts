// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { costMethodSetting } from '../database/tables';

// Row-level security on the cost-method setting (T-27, spec Q-FND-2, Q-SEC-1).
// A Business reads and writes only its own cost method.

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
    truncate cost_method_setting, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(costMethodSetting).values([
    { businessId: 'biz-a', method: 'lot_cost' },
    { businessId: 'biz-b', method: 'lot_cost' },
  ]);
  await testDb.actAsApp();
});

describe('cost method row-level security', () => {
  it('should return only the own Business setting, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(costMethodSetting),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
  });

  it('should change no row of another Business on update', async () => {
    const changed = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(costMethodSetting)
        .set({ method: 'lot_cost' })
        .where(eq(costMethodSetting.businessId, 'biz-b'))
        .returning({ businessId: costMethodSetting.businessId }),
    );

    expect(changed).toEqual([]);
  });
});
