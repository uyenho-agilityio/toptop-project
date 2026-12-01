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
import { account, member, organization, user } from '../database/tables';
import { createAuth } from '../auth';
import { createProfileLookup, getProfile } from '../profile';
import { cookieHeader, signInWithGoogle, testEnv } from './google';

let testDb: TestDb;
let auth: ReturnType<typeof createAuth>;

// Booting PGlite and applying the migrations takes a few seconds.
beforeAll(async () => {
  testDb = await createTestDb();
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(organization).values({
    id: 'biz-locked',
    name: 'Locked Business',
    slug: 'locked-business',
    sellerTypeCode: 'individual',
    status: 'suspended',
  });
  await testDb.db.insert(user).values([
    { id: 'user-minh', name: 'Minh Tran', email: 'minh@example.com' },
    {
      id: 'user-suspended',
      name: 'Suspended',
      email: 'suspended@example.com',
      status: 'suspended',
    },
    { id: 'user-locked-biz', name: 'Locked', email: 'locked@example.com' },
    { id: 'user-none', name: 'Nobody', email: 'nobody@example.com' },
  ]);
  await testDb.db.insert(member).values([
    {
      id: 'm-minh',
      organizationId: 'biz-a',
      userId: 'user-minh',
      role: 'user',
    },
    {
      id: 'm-suspended',
      organizationId: 'biz-a',
      userId: 'user-suspended',
      role: 'user',
    },
    {
      id: 'm-locked',
      organizationId: 'biz-locked',
      userId: 'user-locked-biz',
      role: 'admin',
    },
  ]);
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

describe('getProfile', () => {
  it('should show an Admin with their Business', async () => {
    expect(await getProfile(testDb.db, 'user-a')).toEqual({
      name: 'Admin A',
      email: 'admin-a@example.com',
      role: 'admin',
      businessName: 'Business A',
    });
  });

  it('should show a User with their Business', async () => {
    expect(await getProfile(testDb.db, 'user-minh')).toEqual({
      name: 'Minh Tran',
      email: 'minh@example.com',
      role: 'user',
      businessName: 'Business A',
    });
  });

  it.each([
    ['an account that is not a member', 'user-none'],
    ['a suspended account', 'user-suspended'],
    ['a member of a suspended Business', 'user-locked-biz'],
    ['an unknown account', 'user-unknown'],
  ])('should return nothing for %s', async (_, userId) => {
    expect(await getProfile(testDb.db, userId)).toBeNull();
  });
});

describe('createProfileLookup', () => {
  it('should return nothing for a request with no session', async () => {
    const lookup = createProfileLookup(testDb.db, auth);
    expect(await lookup(new Headers())).toBeNull();
  });

  it('should return the profile of the signed-in member', async () => {
    const lookup = createProfileLookup(testDb.db, auth);
    const response = await signInWithGoogle(auth, 'admin-b@example.com');

    const profile = await lookup(
      new Headers({ cookie: cookieHeader(response) }),
    );
    expect(profile).toEqual({
      name: 'Admin B',
      email: 'admin-b@example.com',
      role: 'admin',
      businessName: 'Business B',
    });
  });
});
