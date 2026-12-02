// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  memberPermission,
  organization,
  systemAuditLog,
  user,
} from '../database/tables';
import { hasAccess } from '../access';
import { changeAccountStatus, changeBusinessStatus } from '../status';

const SYSTEM_ADMIN_ID = 'user-sys';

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
    truncate system_audit_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: SYSTEM_ADMIN_ID,
    name: 'System Admin',
    email: 'sysadmin@example.com',
  });
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-a',
    moduleCode: 'sales',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

// The superuser reads bypass RLS, so the checks run as the owner.
const asOwner = async <T>(run: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  try {
    return await run();
  } finally {
    await testDb.actAsApp();
  }
};

const logRows = () => asOwner(() => testDb.db.select().from(systemAuditLog));

const accountStatus = (userId: string) =>
  asOwner(async () => {
    const [row] = await testDb.db
      .select({ status: user.status })
      .from(user)
      .where(eq(user.id, userId));
    return row.status;
  });

const businessStatus = (businessId: string) =>
  asOwner(async () => {
    const [row] = await testDb.db
      .select({ status: organization.status })
      .from(organization)
      .where(eq(organization.id, businessId));
    return row.status;
  });

const suspendAccount = (userId: string, isSystemAdmin = true) =>
  changeAccountStatus(testDb.db, {
    actorUserId: SYSTEM_ADMIN_ID,
    isSystemAdmin,
    userId,
    status: 'suspended',
  });

const activateAccount = (userId: string) =>
  changeAccountStatus(testDb.db, {
    actorUserId: SYSTEM_ADMIN_ID,
    isSystemAdmin: true,
    userId,
    status: 'active',
  });

describe('changeAccountStatus', () => {
  it('should suspend an account and write a log entry with who, what and when', async () => {
    await suspendAccount('user-a');

    expect(await accountStatus('user-a')).toBe('suspended');
    const [entry] = await logRows();
    expect(entry).toMatchObject({
      actorUserId: SYSTEM_ADMIN_ID,
      action: 'account.suspended',
      targetType: 'user',
      targetId: 'user-a',
      businessId: null,
    });
    expect(entry.createdAt).toBeInstanceOf(Date);
  });

  it('should block a suspended account on its next request and restore it when activated', async () => {
    expect(await hasAccess(testDb.db, 'user-a')).toBe(true);

    await suspendAccount('user-a');
    expect(await hasAccess(testDb.db, 'user-a')).toBe(false);

    await activateAccount('user-a');
    expect(await hasAccess(testDb.db, 'user-a')).toBe(true);
    expect((await logRows()).map(row => row.action)).toEqual([
      'account.suspended',
      'account.activated',
    ]);
  });

  it('should refuse a System Admin who tries to suspend their own account', async () => {
    await expect(suspendAccount(SYSTEM_ADMIN_ID)).rejects.toMatchObject({
      status: 409,
    });

    expect(await accountStatus(SYSTEM_ADMIN_ID)).toBe('active');
    expect(await logRows()).toEqual([]);
  });

  it('should refuse a caller that is not the System Admin and change nothing', async () => {
    await expect(suspendAccount('user-a', false)).rejects.toMatchObject({
      status: 403,
    });

    expect(await accountStatus('user-a')).toBe('active');
    expect(await logRows()).toEqual([]);
  });

  it('should answer 404 for an account that does not exist', async () => {
    await expect(suspendAccount('user-missing')).rejects.toMatchObject({
      status: 404,
    });
    expect(await logRows()).toEqual([]);
  });

  it('should write no log entry when the account already has that status', async () => {
    await activateAccount('user-a');

    expect(await logRows()).toEqual([]);
  });
});

describe('changeBusinessStatus', () => {
  const setBusiness = (
    businessId: string,
    status: 'active' | 'suspended',
    isSystemAdmin = true,
  ) =>
    changeBusinessStatus(testDb.db, {
      actorUserId: SYSTEM_ADMIN_ID,
      isSystemAdmin,
      businessId,
      status,
    });

  it('should block every member of a suspended Business but keep their accounts and grants', async () => {
    await setBusiness('biz-a', 'suspended');

    expect(await businessStatus('biz-a')).toBe('suspended');
    expect(await hasAccess(testDb.db, 'user-a')).toBe(false);
    expect(await accountStatus('user-a')).toBe('active');
    const grants = await asOwner(() =>
      testDb.db
        .select()
        .from(memberPermission)
        .where(eq(memberPermission.businessId, 'biz-a')),
    );
    expect(grants).toHaveLength(1);

    const [entry] = await logRows();
    expect(entry).toMatchObject({
      actorUserId: SYSTEM_ADMIN_ID,
      action: 'business.suspended',
      targetType: 'business',
      targetId: 'biz-a',
      businessId: 'biz-a',
    });
  });

  it('should restore the members of a Business when it is activated again, with the same grants', async () => {
    await setBusiness('biz-a', 'suspended');

    await setBusiness('biz-a', 'active');

    expect(await businessStatus('biz-a')).toBe('active');
    expect(await hasAccess(testDb.db, 'user-a')).toBe(true);
    expect((await logRows()).map(row => row.action)).toEqual([
      'business.suspended',
      'business.activated',
    ]);
  });

  it('should refuse a caller that is not the System Admin and change nothing', async () => {
    await expect(
      setBusiness('biz-a', 'suspended', false),
    ).rejects.toMatchObject({ status: 403 });

    expect(await businessStatus('biz-a')).toBe('active');
    expect(await logRows()).toEqual([]);
  });

  it('should refuse the Admin of Business A who targets Business B and change nothing', async () => {
    await expect(
      changeBusinessStatus(testDb.db, {
        actorUserId: 'user-a',
        isSystemAdmin: false,
        businessId: 'biz-b',
        status: 'suspended',
      }),
    ).rejects.toMatchObject({ status: 403 });

    expect(await businessStatus('biz-b')).toBe('active');
    expect(await logRows()).toEqual([]);
  });

  it('should refuse the Admin of Business A who targets a user of Business B and change nothing', async () => {
    await expect(
      changeAccountStatus(testDb.db, {
        actorUserId: 'user-a',
        isSystemAdmin: false,
        userId: 'user-b',
        status: 'suspended',
      }),
    ).rejects.toMatchObject({ status: 403 });

    expect(await accountStatus('user-b')).toBe('active');
    expect(await logRows()).toEqual([]);
  });

  it('should answer 404 for a Business that does not exist', async () => {
    await expect(setBusiness('biz-missing', 'suspended')).rejects.toMatchObject(
      { status: 404 },
    );
  });

  it('should keep the Admin account active when its Business is suspended', async () => {
    await setBusiness('biz-a', 'suspended');

    expect(await accountStatus('user-a')).toBe('active');
  });
});
