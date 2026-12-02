// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_MODULES } from '@/constants';
import type { ModuleCode } from '@/types';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, user } from '../database/tables';
import { setModuleAccess } from '../module-access';
import { isBusinessPermitted, listPermittedModules } from '../permissions';

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userOfA = { businessId: 'biz-a', userId: 'user-c' };

// Booting PGlite and applying the migrations takes a few seconds. Each test
// starts from the same seed, then runs as the app role, as in production.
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

const setGrant = (moduleCode: ModuleCode, level: 'view' | 'none') =>
  setModuleAccess(testDb.db, adminA, {
    memberId: 'member-c',
    module: moduleCode,
    level,
  });

describe('isBusinessPermitted', () => {
  it('should let an Admin use the Admin and Ask AI permissions and open every module', async () => {
    expect(await isBusinessPermitted(testDb.db, adminA, 'admin')).toBe(true);
    expect(await isBusinessPermitted(testDb.db, adminA, 'ask-ai')).toBe(true);
    for (const moduleCode of APP_MODULES) {
      expect(
        await isBusinessPermitted(testDb.db, adminA, { module: moduleCode }),
      ).toBe(true);
    }
  });

  it('should deny a User with no grant every module, the Admin role and Ask AI', async () => {
    expect(await isBusinessPermitted(testDb.db, userOfA, 'admin')).toBe(false);
    expect(await isBusinessPermitted(testDb.db, userOfA, 'ask-ai')).toBe(false);
    for (const moduleCode of APP_MODULES) {
      expect(
        await isBusinessPermitted(testDb.db, userOfA, { module: moduleCode }),
      ).toBe(false);
    }
  });

  it('should allow a granted module on the next check and deny it again after a revoke', async () => {
    await setGrant('sales', 'view');
    expect(
      await isBusinessPermitted(testDb.db, userOfA, { module: 'sales' }),
    ).toBe(true);
    expect(
      await isBusinessPermitted(testDb.db, userOfA, { module: 'finance' }),
    ).toBe(false);

    await setGrant('sales', 'none');
    expect(
      await isBusinessPermitted(testDb.db, userOfA, { module: 'sales' }),
    ).toBe(false);
  });

  it('should list only the granted modules of a User, in menu order, and every module of an Admin', async () => {
    await setGrant('reports', 'view');
    await setGrant('overview', 'view');
    expect(await listPermittedModules(testDb.db, userOfA)).toEqual([
      'overview',
      'reports',
    ]);
    expect(await listPermittedModules(testDb.db, adminA)).toEqual([
      ...APP_MODULES,
    ]);
  });

  it('should never allow Tax to a User', async () => {
    expect(
      await isBusinessPermitted(testDb.db, userOfA, { module: 'tax' }),
    ).toBe(false);
  });

  it('should refuse a scope in a Business the account is not a member of', async () => {
    await expect(
      isBusinessPermitted(
        testDb.db,
        { businessId: 'biz-b', userId: 'user-a' },
        'admin',
      ),
    ).rejects.toThrow('not a member');
  });
});
