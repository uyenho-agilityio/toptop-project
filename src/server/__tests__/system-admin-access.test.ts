// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_MODULES } from '@/constants';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { authorizeAccess, type Access } from '../guard';

// The System Admin has no automatic access to any Business data, Finance and
// Tax included (T-17). This runs the same permission check every route and
// module lookup uses, for a System Admin account, including one that is also
// an Admin member of a Business.
let testDb: TestDb;

const accessOf = (userId: string, isSystemAdmin: boolean): Access =>
  ({
    status: 'allowed',
    isSystemAdmin,
    session: { user: { id: userId, email: `${userId}@example.com` } },
  }) as unknown as Access;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
});

describe('System Admin Business access', () => {
  it('should deny the System Admin every Business permission, Finance and Tax included', async () => {
    const authorize = authorizeAccess(testDb.db);
    const access = accessOf('user-a', true);

    expect(await authorize(access, 'admin')).toBe(false);
    expect(await authorize(access, 'ask-ai')).toBe(false);
    for (const moduleCode of APP_MODULES) {
      expect(await authorize(access, { module: moduleCode })).toBe(false);
    }
  });

  it('should still let the same account pass the Admin check when it is not the System Admin', async () => {
    const authorize = authorizeAccess(testDb.db);

    expect(await authorize(accessOf('user-a', false), 'admin')).toBe(true);
    expect(
      await authorize(accessOf('user-a', false), { module: 'finance' }),
    ).toBe(true);
  });
});
