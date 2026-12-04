// @vitest-environment node
import { eq } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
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
import { withBusiness } from '../database/scope';
import { member, platformConnection, shop, user } from '../database/tables';
import { loadConnectionIssueShopsForUser } from '../connections-api';
import { ModuleAccessError } from '../module-access';

// The Admin's notice data, read by the layout through the route-level loader
// (T-36, spec Q-CON-6). The loader resolves the caller's Business from the
// account, then runs the Business-scoped service. The database is the test one.

let testDb: TestDb;

vi.mock('../env', () => ({
  getServerEnv: () => ({ DATABASE_URL: 'postgres://test' }),
}));

vi.mock('../database', async importOriginal => ({
  ...(await importOriginal<typeof import('../database')>()),
  createDb: () => testDb.db,
}));

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate data_change_log, platform_auth_state, platform_connection, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'User C',
    email: 'user-c@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  await testDb.actAsApp();
});

// Marks the named shop's connection as expired, as the refresh job would.
const expireConnectionOf = async (
  scope: { businessId: string; userId: string },
  shopName: string,
) =>
  withBusiness(testDb.db, scope, async ({ tx, businessId }) => {
    const [row] = await tx.select().from(shop).where(eq(shop.name, shopName));
    await tx.insert(platformConnection).values({
      businessId,
      shopId: row.id,
      platformCode: row.platformCode,
      status: 'expired',
      lastError: 'authorization_ended',
      lastErrorAt: new Date('2026-12-04T09:00:00.000Z'),
    });
  });

describe('loadConnectionIssueShopsForUser (T-36)', () => {
  it('should return the names of the expired shops of the Admin Business', async () => {
    await expireConnectionOf(
      { businessId: 'biz-a', userId: 'user-a' },
      'A TikTok',
    );

    expect(await loadConnectionIssueShopsForUser('user-a')).toEqual([
      'A TikTok',
    ]);
  });

  it('should return nothing for an Admin whose Business has no connection issue', async () => {
    expect(await loadConnectionIssueShopsForUser('user-a')).toEqual([]);
  });

  it('should refuse a User of the Business, who never gets the names', async () => {
    await expect(
      loadConnectionIssueShopsForUser('user-c'),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});
