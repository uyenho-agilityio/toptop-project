// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, user } from '../database/tables';
import { listDueRefreshTargets } from '../connections';

// The refresh job's one audited cross-Business read (chosen by the user, PR #98):
// it lists each active Business with its active Admin, as ids only. A User is
// never a refresh target, because the job runs as the Admin.

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate data_change_log, platform_auth_state, platform_connection, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // A User of Business A: a member who is not an Admin, so must not be a target.
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'User C',
    email: 'user-c@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
});

describe('listDueRefreshTargets', () => {
  it('should return only the Business id and the Admin user id of each active Business', async () => {
    const targets = await listDueRefreshTargets(testDb.db);

    for (const target of targets) {
      expect(Object.keys(target).sort()).toEqual(['businessId', 'userId']);
    }
    expect(targets).toEqual(
      expect.arrayContaining([
        { businessId: 'biz-a', userId: 'user-a' },
        { businessId: 'biz-b', userId: 'user-b' },
      ]),
    );
    expect(targets).toHaveLength(2);
  });

  it('should leave out a non-Admin member of a Business', async () => {
    const targets = await listDueRefreshTargets(testDb.db);

    expect(targets.map(target => target.userId)).not.toContain('user-c');
  });
});
