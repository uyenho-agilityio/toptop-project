// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_MODULES } from '@/constants';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { member, memberPermission, user } from '../database/tables';
import { hasAccess } from '../access';
import { setModuleAccess } from '../module-access';
import { listMembers, removeMember } from '../members';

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
  await testDb.db.insert(user).values([
    { id: 'user-c', name: 'Minh', email: 'minh@example.com' },
    { id: 'user-d', name: 'Lan', email: 'lan@example.com' },
  ]);
  await testDb.db.insert(member).values([
    { id: 'member-c', organizationId: 'biz-a', userId: 'user-c', role: 'user' },
    { id: 'member-d', organizationId: 'biz-a', userId: 'user-d', role: 'user' },
  ]);
  await testDb.actAsApp();
  await setModuleAccess(testDb.db, adminA, {
    memberId: 'member-c',
    module: 'sales',
    level: 'view',
  });
  await setModuleAccess(testDb.db, adminA, {
    memberId: 'member-c',
    module: 'reports',
    level: 'view',
  });
});

const members = (scope: typeof adminA) =>
  withBusiness(testDb.db, scope, context => listMembers(context));

const remove = (scope: typeof adminA, memberId: string) =>
  withBusiness(testDb.db, scope, context => removeMember(context, memberId));

describe('listMembers', () => {
  it('should list each member of the Business with its name, email, role and modules', async () => {
    const result = await members(adminA);

    expect(result).toEqual([
      expect.objectContaining({
        id: 'member-a',
        name: 'Admin A',
        email: 'admin-a@example.com',
        role: 'admin',
        modules: [...APP_MODULES],
      }),
      expect.objectContaining({
        id: 'member-c',
        name: 'Minh',
        role: 'user',
        modules: ['sales', 'reports'],
      }),
      expect.objectContaining({
        id: 'member-d',
        name: 'Lan',
        role: 'user',
        modules: [],
      }),
    ]);
  });

  it('should not list members of another Business', async () => {
    const result = await members(adminA);

    expect(result.map(row => row.id)).not.toContain('member-b');
  });

  it('should refuse a User, who cannot see the member list', async () => {
    await expect(members(userOfA)).rejects.toMatchObject({ status: 403 });
  });
});

describe('removeMember', () => {
  it('should remove a User, and that User is blocked at once with its grants gone', async () => {
    await remove(adminA, 'member-c');

    expect(await hasAccess(testDb.db, 'user-c')).toBe(false);
    // Read as the owner, so RLS does not hide the rows: they must be gone.
    await testDb.client.exec('reset role');
    const grants = await testDb.db
      .select({ id: memberPermission.id })
      .from(memberPermission)
      .where(eq(memberPermission.memberId, 'member-c'));
    await testDb.actAsApp();
    expect(grants).toEqual([]);
  });

  it('should leave the other members of the Business', async () => {
    await remove(adminA, 'member-c');

    const result = await members(adminA);

    expect(result.map(row => row.id)).toEqual(['member-a', 'member-d']);
  });

  it('should refuse to remove an Admin', async () => {
    await expect(remove(adminA, 'member-a')).rejects.toMatchObject({
      status: 409,
    });
  });

  it('should not find a member of another Business', async () => {
    await expect(remove(adminA, 'member-b')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('should refuse a removal from a User', async () => {
    await expect(remove(userOfA, 'member-d')).rejects.toMatchObject({
      status: 403,
    });
  });
});
