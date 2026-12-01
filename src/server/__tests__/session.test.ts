// @vitest-environment node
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
import { account } from '../database/tables';
import { createAuth } from '../auth';
import { createSignOut } from '../session';
import { BASE_URL, cookieHeader, signInWithGoogle, testEnv } from './google';

// The Next.js request APIs a Server Action uses: the incoming headers, the
// active locale and the redirect.
const requestHeaders = vi.hoisted(() => ({ current: new Headers() }));
vi.mock('next/headers', async importOriginal => ({
  ...(await importOriginal<typeof import('next/headers')>()),
  headers: async () => requestHeaders.current,
}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'vi' }));
const redirect = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ redirect }));

let testDb: TestDb;
let auth: ReturnType<typeof createAuth>;

beforeAll(async () => {
  testDb = await createTestDb();
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(account).values({
    id: 'account-b',
    accountId: 'google-admin-b@example.com',
    providerId: 'google',
    userId: 'user-b',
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

describe('createSignOut', () => {
  it('should end the session of the request and send the person to the sign-in page', async () => {
    const cookie = cookieHeader(
      await signInWithGoogle(auth, 'admin-b@example.com'),
    );
    requestHeaders.current = new Headers({ cookie, origin: BASE_URL });

    await createSignOut(auth)();

    expect(
      await auth.api.getSession({ headers: new Headers({ cookie }) }),
    ).toBeNull();
    expect(redirect).toHaveBeenCalledWith('/vi/sign-in');
  });
});
