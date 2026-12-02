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
import { withBusiness } from '../database/scope';
import {
  canOpenModule,
  getMemberModules,
  ModuleAccessError,
  setModuleAccess,
} from '../module-access';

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

const grant = (module: ModuleCode, memberId = 'member-c') =>
  setModuleAccess(testDb.db, adminA, { memberId, module, level: 'view' });

const revoke = (module: ModuleCode, memberId = 'member-c') =>
  setModuleAccess(testDb.db, adminA, { memberId, module, level: 'none' });

// One request's check: a Business-scoped transaction, as the API runs it.
const canOpen = (
  scope: { businessId: string; userId: string },
  module: ModuleCode,
) => withBusiness(testDb.db, scope, context => canOpenModule(context, module));

const modulesOf = (memberId: string) =>
  withBusiness(testDb.db, adminA, context =>
    getMemberModules(context, memberId),
  );

describe('canOpenModule', () => {
  it('should give a new User no module until an Admin assigns one', async () => {
    const allowed = await Promise.all(
      APP_MODULES.filter(module => module !== 'tax').map(module =>
        canOpen(userOfA, module),
      ),
    );

    expect(allowed).not.toContain(true);
  });

  it('should give an invited Admin every module, Tax included', async () => {
    const allowed = await Promise.all(
      APP_MODULES.map(module => canOpen(adminA, module)),
    );

    expect(allowed.every(Boolean)).toBe(true);
  });

  it('should let a User open only the module that is granted as View', async () => {
    await grant('sales');

    expect(await canOpen(userOfA, 'sales')).toBe(true);
    expect(await canOpen(userOfA, 'marketing')).toBe(false);
  });

  it('should never let a User open Tax, even with a grant row', async () => {
    await expect(grant('tax')).rejects.toThrow(ModuleAccessError);

    expect(await canOpen(userOfA, 'tax')).toBe(false);
  });

  it('should apply a grant and a revoke on the next check', async () => {
    expect(await canOpen(userOfA, 'sales')).toBe(false);

    await grant('sales');
    expect(await canOpen(userOfA, 'sales')).toBe(true);

    await revoke('sales');
    expect(await canOpen(userOfA, 'sales')).toBe(false);
  });

  it('should refuse a caller who is not a member of the Business', async () => {
    await expect(
      canOpen({ businessId: 'biz-b', userId: 'user-c' }, 'sales'),
    ).rejects.toThrow(/not a member/);
  });
});

describe('setModuleAccess', () => {
  it('should grant View and return the modules the member can open', async () => {
    const result = await grant('sales');

    expect(result).toEqual({
      memberId: 'member-c',
      role: 'user',
      modules: ['sales'],
    });
  });

  it('should keep one row per module when View is granted twice', async () => {
    await grant('sales');
    const result = await grant('sales');

    expect(result.modules).toEqual(['sales']);
  });

  it('should remove the row when access is set to No Access', async () => {
    await grant('sales');
    await grant('finance');

    const result = await revoke('sales');

    expect(result.modules).toEqual(['finance']);
  });

  it('should refuse a change from a User', async () => {
    await expect(
      setModuleAccess(testDb.db, userOfA, {
        memberId: 'member-c',
        module: 'sales',
        level: 'view',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('should refuse a change to an Admin, whose modules come from the role', async () => {
    await expect(
      setModuleAccess(testDb.db, adminA, {
        memberId: 'member-a',
        module: 'sales',
        level: 'none',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse a Tax grant', async () => {
    await expect(
      setModuleAccess(testDb.db, adminA, {
        memberId: 'member-c',
        module: 'tax',
        level: 'view',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should not find a member of another Business', async () => {
    await expect(
      setModuleAccess(testDb.db, adminA, {
        memberId: 'member-b',
        module: 'sales',
        level: 'view',
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('getMemberModules', () => {
  it('should return no modules for a new User', async () => {
    const result = await modulesOf('member-c');

    expect(result).toEqual({ memberId: 'member-c', role: 'user', modules: [] });
  });

  it('should return every module for an Admin member, in menu order', async () => {
    const result = await modulesOf('member-a');

    expect(result.role).toBe('admin');
    expect(result.modules).toEqual([...APP_MODULES]);
  });

  it('should return the granted modules without Tax, in menu order', async () => {
    await grant('reports');
    await grant('sales');

    const result = await modulesOf('member-c');

    expect(result.modules).toEqual(['sales', 'reports']);
  });

  it('should not find a member of another Business', async () => {
    await expect(modulesOf('member-b')).rejects.toMatchObject({ status: 404 });
  });
});
