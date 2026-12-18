// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  dataChangeLog,
  member,
  memberPermission,
  user,
} from '../database/tables';
import {
  CostSettingError,
  getCostSettings,
  setCostSetting,
} from '../cost-setting';

// Cost settings per platform (T-26, spec m4-profit-engine Q-PRF-3). Only an Admin
// changes them; every change is written to the change log; nothing is pre-filled.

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
    truncate cost_setting, data_change_log, member_permission, invitation, member, shop, organization, "user" restart identity cascade;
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

describe('getCostSettings', () => {
  it('should return nothing entered when the Business has never set a rate', async () => {
    expect(await getCostSettings(testDb.db, adminA)).toEqual([]);
  });
});

describe('setCostSetting', () => {
  it('should save the rate the Admin enters and return it on the next read', async () => {
    await setCostSetting(testDb.db, adminA, {
      platform: 'tiktok_shop',
      totalRate: 0.21,
      split: null,
      shippingPerOrder: 15_000,
      packagingPerOrder: 5_000,
    });

    const [saved] = await getCostSettings(testDb.db, adminA);
    expect(saved).toMatchObject({
      platform: 'tiktok_shop',
      totalRate: 0.21,
      shippingPerOrder: 15_000,
      packagingPerOrder: 5_000,
    });
  });

  it('should refuse a change from a member who is not an Admin', async () => {
    await expect(
      setCostSetting(testDb.db, userC, {
        platform: 'shopee',
        totalRate: 0.1,
        split: null,
        shippingPerOrder: null,
        packagingPerOrder: null,
      }),
    ).rejects.toBeInstanceOf(CostSettingError);
  });

  it('should refuse an invalid rate with a 400 error', async () => {
    await expect(
      setCostSetting(testDb.db, adminA, {
        platform: 'shopee',
        totalRate: 1.5,
        split: null,
        shippingPerOrder: null,
        packagingPerOrder: null,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should write the change to the change log', async () => {
    await setCostSetting(testDb.db, adminA, {
      platform: 'shopee',
      totalRate: 0.1,
      split: null,
      shippingPerOrder: null,
      packagingPerOrder: null,
    });

    const logged = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ recordType: dataChangeLog.recordType }).from(dataChangeLog),
    );
    expect(logged.map(row => row.recordType)).toEqual(['cost_setting']);
  });
});
