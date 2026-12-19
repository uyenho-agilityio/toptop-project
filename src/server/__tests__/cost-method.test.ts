// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { user, member } from '../database/tables';
import { getCostMethod, setCostMethod, CostMethodError } from '../cost-method';

// The Business cost method (T-27, spec m4-profit-engine Q-PRF-4). Every member reads it; only
// an Admin changes it.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const memberA = { businessId: 'biz-a', userId: 'user-c' };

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
  await testDb.actAsApp();
});

describe('cost method', () => {
  it('should read the default lot cost when the Business has no setting', async () => {
    expect(await getCostMethod(testDb.db, memberA)).toBe('lot_cost');
  });

  it('should let an Admin save the method', async () => {
    expect(await setCostMethod(testDb.db, adminA, { method: 'lot_cost' })).toBe(
      'lot_cost',
    );
  });

  it('should refuse a change from a member who is not an Admin', async () => {
    await expect(
      setCostMethod(testDb.db, memberA, { method: 'lot_cost' }),
    ).rejects.toBeInstanceOf(CostMethodError);
  });

  it('should refuse a method outside the known list', async () => {
    await expect(
      setCostMethod(testDb.db, adminA, { method: 'average' }),
    ).rejects.toBeInstanceOf(CostMethodError);
  });
});
