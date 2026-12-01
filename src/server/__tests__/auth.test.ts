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
import { account, organization, session, user } from '../database/tables';
import { createAuth } from '../auth';
import { BASE_URL, cookieHeader, signInWithGoogle, testEnv } from './google';

let testDb: TestDb;
let auth: ReturnType<typeof createAuth>;

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await seedTwoBusinesses(testDb.db);
  // Admin B signed in with Google before: a returning member.
  await testDb.db.insert(account).values({
    id: 'account-b',
    accountId: 'google-admin-b@example.com',
    providerId: 'google',
    userId: 'user-b',
  });
  // A User who signed in before and was then removed from the Business.
  await testDb.db.insert(user).values({
    id: 'user-removed',
    name: 'Removed',
    email: 'removed@example.com',
  });
  await testDb.db.insert(account).values({
    id: 'account-removed',
    accountId: 'google-removed@example.com',
    providerId: 'google',
    userId: 'user-removed',
  });
  await testDb.actAsApp();
  auth = createAuth(testDb.db, testEnv);
}, 30_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await testDb.client.close();
});

const sessionCookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .find(cookie => cookie.startsWith('__Secure-better-auth.session_token='));

const getSession = (cookie: string) =>
  auth.handler(
    new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie } }),
  );

describe('Google sign-in', () => {
  it('should sign in an invited email and set a HttpOnly, Secure, SameSite=Lax session cookie', async () => {
    const response = await signInWithGoogle(auth, 'invitee-a@example.com');

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/');
    const cookie = sessionCookieOf(response);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
  });

  it('should sign a returning member in again, keep the session on the next requests and end it on sign-out', async () => {
    const response = await signInWithGoogle(auth, 'admin-b@example.com');
    const cookie = cookieHeader(response);

    const first = await getSession(cookie);
    const again = await getSession(cookie);
    expect((await first.json()).user.email).toBe('admin-b@example.com');
    expect((await again.json()).user.email).toBe('admin-b@example.com');

    const signedOut = await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: {
          cookie,
          origin: BASE_URL,
          'content-type': 'application/json',
        },
        body: '{}',
      }),
    );
    expect(signedOut.status).toBe(200);
    expect(await (await getSession(cookie)).json()).toBeNull();
  });

  it('should block a Google account with no invitation and store nothing for it', async () => {
    const response = await signInWithGoogle(auth, 'stranger@example.com');

    expect(response.status).toBe(302);
    const location = new URL(response.headers.get('location') ?? '', BASE_URL);
    expect(location.pathname).toBe('/sign-in');
    expect(location.searchParams.get('error')).toBe('no_access');
    expect(sessionCookieOf(response)).toBeUndefined();

    const users = await testDb.db
      .select()
      .from(user)
      .where(eq(user.email, 'stranger@example.com'));
    expect(users).toEqual([]);
    const sessions = await testDb.db
      .select({ id: session.id })
      .from(session)
      .innerJoin(user, eq(session.userId, user.id))
      .where(eq(user.email, 'stranger@example.com'));
    expect(sessions).toEqual([]);
  });

  it('should sign in the configured System Admin without an invitation and store its account', async () => {
    const response = await signInWithGoogle(auth, 'system-admin@example.com');

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/');
    expect(sessionCookieOf(response)).toBeDefined();
    const users = await testDb.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, 'system-admin@example.com'));
    expect(users).toHaveLength(1);
  });

  it('should block a returning account that is no longer a member of any Business', async () => {
    const response = await signInWithGoogle(auth, 'removed@example.com');

    const location = new URL(response.headers.get('location') ?? '', BASE_URL);
    expect(location.searchParams.get('error')).toBe('no_access');
    expect(sessionCookieOf(response)).toBeUndefined();
  });

  it('should block a Google account whose email is not verified, even when invited', async () => {
    const response = await signInWithGoogle(
      auth,
      'invitee-b@example.com',
      false,
    );

    const location = new URL(response.headers.get('location') ?? '', BASE_URL);
    expect(location.searchParams.get('error')).toBe('no_access');
    expect(sessionCookieOf(response)).toBeUndefined();
  });
});

describe('auth endpoints (deny by default, Q-SEC-1)', () => {
  it('should answer 404 for a Better Auth endpoint that no ticket has opened yet, even when signed in', async () => {
    const signedIn = await signInWithGoogle(auth, 'admin-b@example.com');
    const cookie = cookieHeader(signedIn);

    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/organization/create`, {
        method: 'POST',
        headers: {
          cookie,
          origin: BASE_URL,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ name: 'New Business', slug: 'new-business' }),
      }),
    );

    expect(response.status).toBe(404);
    const organizations = await testDb.db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, 'new-business'));
    expect(organizations).toEqual([]);
  });
});
