// @vitest-environment node
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { APP_MODULES, USER_HIDDEN_MODULES } from '@/constants';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, user } from '../database/tables';
import { authorizeAccess, createWithAccess, type Access } from '../guard';
import { setModuleAccess } from '../module-access';
import { isBusinessPermitted } from '../permissions';

// Every write route (invitation create and revoke, member access change and
// remove) declares the `admin` permission (T-15). These tests run that check for
// a User who holds every module, the path each write route takes.
let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userOfA = { businessId: 'biz-a', userId: 'user-c' };

const allowedAccessOf = (userId: string): Access =>
  ({
    status: 'allowed',
    isSystemAdmin: false,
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
  for (const moduleCode of APP_MODULES.filter(
    code => !(USER_HIDDEN_MODULES as readonly string[]).includes(code),
  )) {
    await setModuleAccess(testDb.db, adminA, {
      memberId: 'member-c',
      module: moduleCode,
      level: 'view',
    });
  }
});

describe('write permission for a User', () => {
  it('should deny the admin permission to a User who holds every module', async () => {
    expect(await isBusinessPermitted(testDb.db, userOfA, 'admin')).toBe(false);
  });

  it('should answer 403 to a User on a write route and never run its handler', async () => {
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const wrapped = createWithAccess(
      async () => allowedAccessOf('user-c') as never,
      authorizeAccess(testDb.db),
    )('admin', handler);

    const response = await wrapped(
      new Request('http://localhost/api/members'),
      {},
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('should let the Admin of the Business pass the same write check', async () => {
    expect(await isBusinessPermitted(testDb.db, adminA, 'admin')).toBe(true);
  });
});
