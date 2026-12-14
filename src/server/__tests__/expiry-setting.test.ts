// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, memberPermission, user } from '../database/tables';
import {
  ExpirySettingError,
  getExpirySetting,
  setExpirySetting,
} from '../expiry-setting';

// The expiry warning window the Admin sets (T-68, spec m3-inventory Q-TRK-3). It defaults to
// 30 days; only an Admin changes it; the app role reads and writes only its own Business.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate expiry_setting, stock_movement, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values([{ id: 'user-c', name: 'User C', email: 'user-c@example.com' }]);
  await testDb.db.insert(member).values([
    {
      id: 'member-c',
      organizationId: 'biz-a',
      userId: 'user-c',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'inventory',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

describe('getExpirySetting', () => {
  it('should give 30 days when the Business has never set a window', async () => {
    expect(await getExpirySetting(testDb.db, adminA)).toEqual({ warnDays: 30 });
  });
});

describe('setExpirySetting', () => {
  it('should save the window the Admin sets and return it on the next read', async () => {
    await setExpirySetting(testDb.db, adminA, { warnDays: 45 });

    expect(await getExpirySetting(testDb.db, adminA)).toEqual({ warnDays: 45 });
  });

  it('should refuse a change from a member who is not an Admin', async () => {
    await expect(
      setExpirySetting(testDb.db, userC, { warnDays: 45 }),
    ).rejects.toBeInstanceOf(ExpirySettingError);
    expect(await getExpirySetting(testDb.db, adminA)).toEqual({ warnDays: 30 });
  });

  it('should refuse a window outside 1 to 365 days', async () => {
    await expect(
      setExpirySetting(testDb.db, adminA, { warnDays: 400 }),
    ).rejects.toThrow();
  });
});
