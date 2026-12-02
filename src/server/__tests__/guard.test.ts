// @vitest-environment node
import { eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { account, member, organization, user } from '../database/tables';
import { createAuth } from '../auth';
import {
  createAccessCheck,
  createWithAccess,
  type Access,
  type Authorize,
} from '../guard';
import { BASE_URL, cookieHeader, signInWithGoogle, testEnv } from './google';

let testDb: TestDb;
let auth: ReturnType<typeof createAuth>;
let checkAccess: ReturnType<typeof createAccessCheck>;

// Members who sign in first and then lose access in one of the three ways.
const people = [
  { id: 'user-removed', email: 'removed-later@example.com', biz: 'biz-a' },
  { id: 'user-suspended', email: 'suspended-later@example.com', biz: 'biz-a' },
  { id: 'user-biz-c', email: 'biz-c-admin@example.com', biz: 'biz-c' },
  { id: 'user-locked', email: 'locked@example.com', biz: 'biz-a' },
];

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(organization).values({
    id: 'biz-c',
    name: 'Business C',
    slug: 'business-c',
    sellerTypeCode: 'individual',
  });
  for (const person of people) {
    await testDb.db
      .insert(user)
      .values({ id: person.id, name: person.id, email: person.email });
    await testDb.db.insert(account).values({
      id: `account-${person.id}`,
      accountId: `google-${person.email}`,
      providerId: 'google',
      userId: person.id,
    });
    await testDb.db.insert(member).values({
      id: `member-${person.id}`,
      organizationId: person.biz,
      userId: person.id,
      role: person.biz === 'biz-c' ? 'admin' : 'user',
    });
  }
  // Suspended from the start: sign-in still lets a member in, the guard does not.
  await testDb.db
    .update(user)
    .set({ status: 'suspended' })
    .where(eq(user.id, 'user-locked'));
  await testDb.db.insert(account).values({
    id: 'account-b',
    accountId: 'google-admin-b@example.com',
    providerId: 'google',
    userId: 'user-b',
  });
  await testDb.actAsApp();
  auth = createAuth(testDb.db, testEnv);
  checkAccess = createAccessCheck(testDb.db, auth, testEnv.SYSTEM_ADMIN_EMAIL);
}, 30_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await testDb.client.close();
});

let signInCount = 0;
// Each sign-in gets its own IP: the sign-in limit is 10 per minute per IP (Q-SEC-4).
const signedInHeaders = async (email: string) => {
  signInCount += 1;
  const response = await signInWithGoogle(
    auth,
    email,
    true,
    `203.0.114.${signInCount}`,
  );
  return new Headers({ cookie: cookieHeader(response) });
};

describe('createAccessCheck', () => {
  it('should report a request with no session cookie as signed out', async () => {
    const { status, session } = await checkAccess(new Headers());
    expect(status).toBe('signed_out');
    expect(session).toBeNull();
  });

  it('should allow the configured System Admin with no Business and flag the role', async () => {
    const headers = await signedInHeaders('system-admin@example.com');
    const result = await checkAccess(headers);
    expect(result).toMatchObject({ status: 'allowed', isSystemAdmin: true });
    const memberships = await testDb.db
      .select({ id: member.id })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(eq(user.email, 'system-admin@example.com'));
    expect(memberships).toEqual([]);
  });

  it('should block the previous System Admin on the next request after the configured email changes', async () => {
    const headers = await signedInHeaders('system-admin@example.com');
    const checkWithNewAdmin = createAccessCheck(
      testDb.db,
      auth,
      'new-admin@example.com',
    );
    expect((await checkWithNewAdmin(headers)).status).toBe('blocked');
  });

  it('should block the System Admin when their account is suspended', async () => {
    const headers = await signedInHeaders('system-admin@example.com');
    expect((await checkAccess(headers)).status).toBe('allowed');

    await testDb.db
      .update(user)
      .set({ status: 'suspended' })
      .where(eq(user.email, 'system-admin@example.com'));
    expect(await checkAccess(headers)).toMatchObject({ status: 'blocked' });

    await testDb.db
      .update(user)
      .set({ status: 'active' })
      .where(eq(user.email, 'system-admin@example.com'));
    expect((await checkAccess(headers)).status).toBe('allowed');
  });

  it('should not flag an ordinary member as System Admin', async () => {
    const headers = await signedInHeaders('admin-b@example.com');
    expect(await checkAccess(headers)).toMatchObject({
      status: 'allowed',
      isSystemAdmin: false,
    });
  });

  it('should allow an active member of an active Business', async () => {
    const headers = await signedInHeaders('admin-b@example.com');
    const { status, session } = await checkAccess(headers);
    expect(status).toBe('allowed');
    expect(session?.user.email).toBe('admin-b@example.com');
  });

  it('should block a signed-in member on the next request after removal', async () => {
    const headers = await signedInHeaders('removed-later@example.com');
    await testDb.db.delete(member).where(eq(member.userId, 'user-removed'));
    expect((await checkAccess(headers)).status).toBe('blocked');
  });

  it('should block a signed-in member on the next request after the account is suspended', async () => {
    const headers = await signedInHeaders('suspended-later@example.com');
    await testDb.db
      .update(user)
      .set({ status: 'suspended' })
      .where(eq(user.id, 'user-suspended'));
    expect((await checkAccess(headers)).status).toBe('blocked');
  });

  it('should block a signed-in member on the next request after the Business is suspended', async () => {
    const headers = await signedInHeaders('biz-c-admin@example.com');
    await testDb.db
      .update(organization)
      .set({ status: 'suspended' })
      .where(eq(organization.id, 'biz-c'));
    expect((await checkAccess(headers)).status).toBe('blocked');
  });
});

describe('createWithAccess', () => {
  const route = (authorize: Authorize = vi.fn(async () => true)) => {
    const handler = vi.fn(
      async (_request: Request, _context: object, access: Access) =>
        Response.json({ email: access.session.user.email }),
    );
    return {
      handler,
      authorize,
      wrapped: createWithAccess(checkAccess, authorize)('admin', handler),
    };
  };
  const request = (headers = new Headers()) =>
    new Request(`${BASE_URL}/api/sales`, { headers });

  it('should answer 401 to a request with no session and not run the handler', async () => {
    const { handler, wrapped } = route();
    const response = await wrapped(request(), {});
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('should answer 403 to a blocked person and not run the handler', async () => {
    const { handler, wrapped } = route();
    const response = await wrapped(
      request(await signedInHeaders('locked@example.com')),
      {},
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'no_access' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('should run the handler with the session for an allowed person', async () => {
    const { handler, wrapped } = route();
    const response = await wrapped(
      request(await signedInHeaders('admin-b@example.com')),
      {},
    );
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
    expect(await response.json()).toEqual({ email: 'admin-b@example.com' });
  });

  it('should answer 403 without data and not run the handler when the permission is denied', async () => {
    const authorize = vi.fn(async () => false);
    const { handler, wrapped } = route(authorize);
    const response = await wrapped(
      request(await signedInHeaders('admin-b@example.com')),
      {},
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'forbidden' });
    expect(authorize).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'allowed' }),
      'admin',
    );
    expect(handler).not.toHaveBeenCalled();
  });

  it('should not check the permission for a request with no session', async () => {
    const authorize = vi.fn(async () => true);
    const { wrapped } = route(authorize);
    await wrapped(request(), {});
    expect(authorize).not.toHaveBeenCalled();
  });
});
