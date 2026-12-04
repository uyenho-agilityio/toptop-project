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
  createMockAdapter,
  mockCode,
  PlatformError,
  type PlatformAdapter,
} from '../platform';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  dataChangeLog,
  member,
  platformAuthState,
  platformConnection,
  shop,
  user,
} from '../database/tables';
import {
  ConnectionError,
  chooseConnectionShop,
  completeAuthorization,
  disconnectShop,
  listConnectionIssues,
  refreshDueConnections,
  startAuthorization,
  type ConnectionDeps,
} from '../connections';
import { loadShops } from '../shops';
import { decryptToken } from '../secrets';
import { ModuleAccessError } from '../module-access';

// Platform connections (T-31A, spec m2-shops-connections). Every test runs against
// the mock platform, with no seller account and no data API call. The
// acceptance criteria are proven here: the single-use, expiring and scoped state;
// encrypted tokens that never reach the change log; disconnect and reconnect; one
// platform shop per TopTop shop; and the refresh job.

let testDb: TestDb;
const KEY = Buffer.alloc(32, 7).toString('base64');
const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-12-04T10:00:00.000Z');

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

let clock = NOW;

// The mock platform, with each call recorded so a test can see the tokens.
const mockAdapter = createMockAdapter('tiktok_shop');
const shopeeAdapter = createMockAdapter('shopee');
const deps = (overrides: Partial<ConnectionDeps> = {}): ConnectionDeps => ({
  adapterFor: platform => {
    if (platform === 'tiktok_shop') return mockAdapter;
    if (platform === 'shopee') return shopeeAdapter;
    return null;
  },
  tokenKey: KEY,
  now: () => clock,
  ...overrides,
});

// The state a start returns: the mock authorization URL carries it.
const stateOf = (url: string) =>
  new URL(url, 'http://x').searchParams.get('state') ?? '';

const shopId = async (name: string) => {
  const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.select().from(shop),
  );
  const found = rows.find(row => row.name === name);
  if (!found) throw new Error(`seed shop ${name} not found`);
  return found.id;
};

const connectionOf = (scope: typeof adminA, id: string) =>
  withBusiness(testDb.db, scope, async ({ tx }) => {
    const [row] = await tx
      .select()
      .from(platformConnection)
      .where(eq(platformConnection.shopId, id));
    return row;
  });

const changeActions = () =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.select().from(dataChangeLog),
  ).then(rows => rows.map(row => row.action));

// Starts and completes an authorization for one shop, as the Admin's browser does.
const connect = async (
  scope: typeof adminA,
  id: string,
  options: {
    shops?: 1 | 2;
    lifetime?: 'standard' | 'short';
    d?: ConnectionDeps;
  } = {},
) => {
  const url = await startAuthorization(
    testDb.db,
    scope,
    id,
    options.d ?? deps(),
  );
  return completeAuthorization(
    testDb.db,
    scope,
    {
      state: stateOf(url),
      code: mockCode({
        shops: options.shops ?? 1,
        lifetime: options.lifetime ?? 'standard',
      }),
    },
    options.d ?? deps(),
  );
};

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  clock = NOW;
  vi.restoreAllMocks();
  await testDb.client.exec(`
    reset role;
    truncate data_change_log, platform_auth_state, platform_connection, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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

describe('startAuthorization', () => {
  it('should return the mock authorization address with a new state', async () => {
    const url = await startAuthorization(
      testDb.db,
      adminA,
      await shopId('A TikTok'),
      deps(),
    );
    expect(url).toMatch(
      /^\/settings\/shops\/authorize\?state=[A-Za-z0-9_-]{43}$/,
    );
  });

  it('should store only the hash of the state, never the state', async () => {
    const url = await startAuthorization(
      testDb.db,
      adminA,
      await shopId('A TikTok'),
      deps(),
    );
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(platformAuthState),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].stateHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].stateHash).not.toContain(stateOf(url));
    expect(rows[0].expiresAt.getTime()).toBe(NOW.getTime() + 10 * 60 * 1000);
  });

  it('should refuse a User (the Admin role is required)', async () => {
    await expect(
      startAuthorization(testDb.db, userC, await shopId('A TikTok'), deps()),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      startAuthorization(testDb.db, userC, await shopId('A TikTok'), deps()),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });

  it('should not find a shop of another Business', async () => {
    const bShop = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(shop),
    );
    await expect(
      startAuthorization(testDb.db, adminA, bShop[0].id, deps()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should refuse an inactive shop', async () => {
    const id = await shopId('A TikTok');
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.update(shop).set({ status: 'inactive' }).where(eq(shop.id, id)),
    );
    await expect(
      startAuthorization(testDb.db, adminA, id, deps()),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse when no connection is available: mode off, for TikTok Shop and Shopee', async () => {
    await expect(
      startAuthorization(
        testDb.db,
        adminA,
        await shopId('A TikTok'),
        deps({ adapterFor: () => null }),
      ),
    ).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('not available'),
    });
    await expect(
      startAuthorization(
        testDb.db,
        adminA,
        await shopId('A Shopee'),
        deps({ adapterFor: () => null }),
      ),
    ).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('not available'),
    });
  });

  it('should refuse a shop that is already connected', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await expect(
      startAuthorization(testDb.db, adminA, id, deps()),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('completeAuthorization: the state', () => {
  it('should connect the shop when the state is valid', async () => {
    const id = await shopId('A TikTok');
    const outcome = await connect(adminA, id);

    expect(outcome).toEqual({ outcome: 'connected', shopId: id });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
      externalShopId: 'tiktok_shop-1',
      externalShopName: 'Mock shop 1',
    });
  });

  it('should reject a state that was already used', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    const callback = {
      state: stateOf(url),
      code: mockCode({ shops: 1, lifetime: 'standard' }),
    };
    await completeAuthorization(testDb.db, adminA, callback, deps());

    await expect(
      completeAuthorization(testDb.db, adminA, callback, deps()),
    ).rejects.toMatchObject({
      status: 400,
      message: 'The connection link expired; try again',
    });
  });

  it('should reject a state that expired after 10 minutes', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    clock = new Date(NOW.getTime() + 10 * 60 * 1000);

    await expect(
      completeAuthorization(
        testDb.db,
        adminA,
        {
          state: stateOf(url),
          code: mockCode({ shops: 1, lifetime: 'standard' }),
        },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should reject a state issued to another Admin, and a state of another Business', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    const callback = {
      state: stateOf(url),
      code: mockCode({ shops: 1, lifetime: 'standard' }),
    };

    await expect(
      completeAuthorization(testDb.db, adminB, callback, deps()),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should reject a state it never issued', async () => {
    await expect(
      completeAuthorization(
        testDb.db,
        adminA,
        {
          state: 'x'.repeat(43),
          code: mockCode({ shops: 1, lifetime: 'standard' }),
        },
        deps(),
      ),
    ).rejects.toBeInstanceOf(ConnectionError);
  });

  it('should not connect a shop that was deactivated while the Admin was authorizing', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.update(shop).set({ status: 'inactive' }).where(eq(shop.id, id)),
    );

    const outcome = await completeAuthorization(
      testDb.db,
      adminA,
      {
        state: stateOf(url),
        code: mockCode({ shops: 1, lifetime: 'standard' }),
      },
      deps(),
    );
    expect(outcome).toEqual({ outcome: 'failed', shopId: id });
    expect(await connectionOf(adminA, id)).toBeUndefined();
  });

  it('should change nothing when the Admin denies the authorization', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    const outcome = await completeAuthorization(
      testDb.db,
      adminA,
      { state: stateOf(url), error: 'access_denied' },
      deps(),
    );

    expect(outcome).toEqual({ outcome: 'cancelled', shopId: id });
    expect(await connectionOf(adminA, id)).toBeUndefined();
  });

  it('should refuse a code the platform did not issue, with no change', async () => {
    const id = await shopId('A TikTok');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    const outcome = await completeAuthorization(
      testDb.db,
      adminA,
      { state: stateOf(url), code: 'forged' },
      deps(),
    );
    expect(outcome).toEqual({ outcome: 'failed', shopId: id });
    expect(await connectionOf(adminA, id)).toBeUndefined();
  });
});

describe('completeAuthorization: tokens and the change log', () => {
  it('should store the tokens encrypted, so the stored value is not the plain token', async () => {
    const id = await shopId('A TikTok');
    const seen: string[] = [];
    const spy: PlatformAdapter = {
      ...mockAdapter,
      exchangeCode: async (code, now) => {
        const result = await mockAdapter.exchangeCode(code, now);
        seen.push(result.tokens.accessToken);
        return result;
      },
    };
    await connect(adminA, id, { d: deps({ adapterFor: () => spy }) });

    const row = await connectionOf(adminA, id);
    expect(row.accessTokenEncrypted).not.toContain(seen[0]);
    await expect(
      decryptToken(row.accessTokenEncrypted ?? '', KEY),
    ).resolves.toBe(seen[0]);
  });

  it('should write a change-log entry with no token in it', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);

    const entries = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    const connected = entries.find(
      entry => entry.action === 'connection.connected',
    );
    expect(connected).toMatchObject({ recordType: 'connection' });
    expect(JSON.stringify(entries)).not.toMatch(/mock-access|mock-refresh/);
  });
});

describe('several platform shops (Q-CON-5)', () => {
  it('should let the Admin pick one of the returned platform shops, and connect only that one', async () => {
    const id = await shopId('A TikTok');
    const outcome = await connect(adminA, id, { shops: 2 });
    expect(outcome).toEqual({ outcome: 'choose', shopId: id });
    expect(await connectionOf(adminA, id)).toBeUndefined();

    // The choice expires 10 minutes after NOW. Read the shops at NOW, not at the
    // wall clock, or the choice reads as expired once the real time passes it.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const shops = await loadShops(testDb.db, adminA).finally(() =>
      vi.useRealTimers(),
    );
    const [view] = shops.filter(item => item.id === id);
    expect(view.choices).toHaveLength(2);

    const chosen = await chooseConnectionShop(
      testDb.db,
      adminA,
      id,
      { externalShopId: 'tiktok_shop-2' },
      deps(),
    );
    expect(chosen.connection).toMatchObject({
      status: 'connected',
      externalShopId: 'tiktok_shop-2',
    });
    expect(chosen.choices).toEqual([]);
  });

  it('should refuse a platform shop that was not offered', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id, { shops: 2 });
    await expect(
      chooseConnectionShop(
        testDb.db,
        adminA,
        id,
        { externalShopId: 'tiktok_shop-9' },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse the choice after its 10 minutes', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id, { shops: 2 });
    clock = new Date(NOW.getTime() + 10 * 60 * 1000);
    await expect(
      chooseConnectionShop(
        testDb.db,
        adminA,
        id,
        { externalShopId: 'tiktok_shop-1' },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('one platform shop, one TopTop shop (Q-CON-4)', () => {
  it('should refuse a platform shop already connected in another Business, without naming it', async () => {
    await connect(adminA, await shopId('A TikTok'));
    const bId = (
      await withBusiness(testDb.db, adminB, ({ tx }) => tx.select().from(shop))
    )[0].id;

    const outcome = await connect(adminB, bId);
    expect(outcome).toEqual({ outcome: 'taken', shopId: bId });
    expect(await connectionOf(adminB, bId)).toBeUndefined();
  });
});

describe('disconnect and reconnect', () => {
  it('should disconnect: status disconnected, tokens cleared, the platform shop id kept', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    const view = await disconnectShop(testDb.db, adminA, id, deps());

    expect(view.connection).toMatchObject({
      status: 'disconnected',
      externalShopId: 'tiktok_shop-1',
    });
    const row = await connectionOf(adminA, id);
    expect(row.accessTokenEncrypted).toBeNull();
    expect(row.refreshTokenEncrypted).toBeNull();
    expect(await changeActions()).toContain('connection.disconnected');
  });

  it('should ask the platform to revoke the token, and still disconnect when the revoke fails', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    const errorLog = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const failing: PlatformAdapter = {
      ...mockAdapter,
      revoke: async () => {
        throw new PlatformError('unavailable', 'network down');
      },
    };

    const view = await disconnectShop(
      testDb.db,
      adminA,
      id,
      deps({ adapterFor: () => failing }),
    );

    expect(view.connection?.status).toBe('disconnected');
    const logged = errorLog.mock.calls.flat().join(' ');
    expect(logged).toContain('unavailable');
    expect(logged).not.toMatch(/mock-refresh|mock-access/);
  });

  it('should refuse to disconnect a shop with no connection', async () => {
    await expect(
      disconnectShop(testDb.db, adminA, await shopId('A TikTok'), deps()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should reconnect the same platform shop after a disconnect', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await disconnectShop(testDb.db, adminA, id, deps());

    expect(await connect(adminA, id)).toEqual({
      outcome: 'connected',
      shopId: id,
    });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
    });
  });

  it('should let a platform shop be connected to another shop after its disconnect', async () => {
    const aId = await shopId('A TikTok');
    await connect(adminA, aId);
    await disconnectShop(testDb.db, adminA, aId, deps());

    const bId = (
      await withBusiness(testDb.db, adminB, ({ tx }) => tx.select().from(shop))
    )[0].id;
    expect(await connect(adminB, bId)).toEqual({
      outcome: 'connected',
      shopId: bId,
    });
  });

  it('should return the same platform shop on reconnect, and refuse a different one', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(platformConnection)
        .set({ status: 'expired' })
        .where(eq(platformConnection.shopId, id)),
    );

    const other = createMockAdapter('tiktok_shop');
    const different: PlatformAdapter = {
      ...other,
      exchangeCode: async (code, now) => {
        const result = await other.exchangeCode(code, now);
        return {
          ...result,
          shops: [
            { externalShopId: 'tiktok_shop-7', externalShopName: 'Other' },
          ],
        };
      },
    };
    const outcome = await connect(adminA, id, {
      d: deps({ adapterFor: () => different }),
    });
    expect(outcome).toEqual({ outcome: 'different', shopId: id });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'expired',
      externalShopId: 'tiktok_shop-1',
    });
  });

  it('should keep a reconnect on the same platform shop even when several are returned', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(platformConnection)
        .set({ status: 'error' })
        .where(eq(platformConnection.shopId, id)),
    );
    expect(await connect(adminA, id, { shops: 2 })).toEqual({
      outcome: 'connected',
      shopId: id,
    });
    expect(await connectionOf(adminA, id)).toMatchObject({
      externalShopId: 'tiktok_shop-1',
    });
  });
});

describe('refreshDueConnections', () => {
  it('should renew a token that expires within 24 hours and keep the connection', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);

    clock = new Date(NOW.getTime() + 25 * HOUR); // the 48-hour token now has 23 hours left
    const summary = await refreshDueConnections(testDb.db, deps());

    expect(summary).toEqual({
      checked: 1,
      refreshed: 1,
      expired: 0,
      failed: 0,
    });
    const row = await connectionOf(adminA, id);
    expect(row.status).toBe('connected');
    expect(row.tokenExpiresAt?.getTime()).toBe(clock.getTime() + 48 * HOUR);
    expect(await changeActions()).toContain('connection.refreshed');
  });

  it('should leave a token alone while it lasts more than 24 hours', async () => {
    await connect(adminA, await shopId('A TikTok'));
    const summary = await refreshDueConnections(testDb.db, deps());
    expect(summary.refreshed).toBe(0);
  });

  it('should set expired with a cause when the refresh token has ended', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 200 * 24 * HOUR);
    const summary = await refreshDueConnections(testDb.db, deps());

    expect(summary.expired).toBe(1);
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'expired',
      lastError: 'authorization_ended',
    });
  });

  it('should set error with a cause when the platform fails, and retry it on the next run', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 25 * HOUR);

    const down: PlatformAdapter = {
      ...mockAdapter,
      refresh: async () => {
        throw new PlatformError('unavailable', 'timeout');
      },
    };
    const failed = await refreshDueConnections(
      testDb.db,
      deps({ adapterFor: () => down }),
    );
    expect(failed.failed).toBe(1);
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'error',
      lastError: 'renewal_failed',
    });
    expect((await connectionOf(adminA, id)).lastErrorAt).toBeInstanceOf(Date);

    const retried = await refreshDueConnections(testDb.db, deps());
    expect(retried.refreshed).toBe(1);
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
      lastError: null,
    });
  });

  it('should set error with the refused cause when the platform refuses the renewal', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 25 * HOUR);
    const refusing: PlatformAdapter = {
      ...mockAdapter,
      refresh: async () => {
        throw new PlatformError('refused', 'no');
      },
    };
    await refreshDueConnections(
      testDb.db,
      deps({ adapterFor: () => refusing }),
    );
    expect(await connectionOf(adminA, id)).toMatchObject({
      lastError: 'renewal_refused',
    });
  });

  it('should not renew the connection of an inactive shop', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.update(shop).set({ status: 'inactive' }).where(eq(shop.id, id)),
    );
    clock = new Date(NOW.getTime() + 25 * HOUR);
    const summary = await refreshDueConnections(testDb.db, deps());
    expect(summary.checked).toBe(0);
  });

  it('should mark a token it cannot decrypt as expired, which needs a reconnect', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 25 * HOUR);
    const otherKey = Buffer.alloc(32, 9).toString('base64');
    await refreshDueConnections(testDb.db, deps({ tokenKey: otherKey }));
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'expired',
      lastError: 'token_unreadable',
    });
  });
});

describe('isolation', () => {
  it('should not show a connection of one Business to another', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(platformConnection),
    );
    expect(rows).toEqual([]);
  });

  it('should show the connection and the pending choices in the shop list', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    const views = await loadShops(testDb.db, adminA);
    expect(views.find(item => item.id === id)?.connection).toMatchObject({
      status: 'connected',
      externalShopName: 'Mock shop 1',
    });
    expect(views.find(item => item.name === 'A Shopee')?.connection).toBeNull();
  });

  it('should keep the pending choices out of another Business', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id, { shops: 2 });
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(platformAuthState),
    );
    expect(rows).toEqual([]);
  });
});

describe('error surface', () => {
  it('should answer 404 for a shop id that is not in the Business', async () => {
    await expect(
      chooseConnectionShop(
        testDb.db,
        adminA,
        '00000000-0000-4000-8000-000000000000',
        { externalShopId: '1' },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should keep the member table untouched by the refresh job', async () => {
    const before = await testDb.db.select().from(member);
    await refreshDueConnections(testDb.db, deps());
    expect(await testDb.db.select().from(member)).toEqual(before);
  });
});

// Shopee (T-32A): the same flow as TikTok Shop, through the Shopee mock adapter.
// Each test starts from an empty connection table (beforeEach).
describe('Shopee (T-32A)', () => {
  it('should connect a Shopee shop and reject the same state a second time (single use)', async () => {
    const id = await shopId('A Shopee');
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    const callback = {
      state: stateOf(url),
      code: mockCode({ shops: 1, lifetime: 'standard' }),
    };

    await expect(
      completeAuthorization(testDb.db, adminA, callback, deps()),
    ).resolves.toEqual({ outcome: 'connected', shopId: id });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
      externalShopId: 'shopee-1',
      externalShopName: 'Mock shop 1',
    });
    await expect(
      completeAuthorization(testDb.db, adminA, callback, deps()),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should reject an expired Shopee state, and a Shopee state of another Business', async () => {
    const id = await shopId('A Shopee');
    const expiredUrl = await startAuthorization(testDb.db, adminA, id, deps());
    clock = new Date(NOW.getTime() + 10 * 60 * 1000);
    await expect(
      completeAuthorization(
        testDb.db,
        adminA,
        {
          state: stateOf(expiredUrl),
          code: mockCode({ shops: 1, lifetime: 'standard' }),
        },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 400 });

    clock = NOW;
    const url = await startAuthorization(testDb.db, adminA, id, deps());
    await expect(
      completeAuthorization(
        testDb.db,
        adminB,
        {
          state: stateOf(url),
          code: mockCode({ shops: 1, lifetime: 'standard' }),
        },
        deps(),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should store the Shopee tokens encrypted, and keep them out of the change log', async () => {
    const id = await shopId('A Shopee');
    const seen: string[] = [];
    const spy: PlatformAdapter = {
      ...shopeeAdapter,
      exchangeCode: async (code, now) => {
        const result = await shopeeAdapter.exchangeCode(code, now);
        seen.push(result.tokens.accessToken, result.tokens.refreshToken);
        return result;
      },
    };
    await connect(adminA, id, { d: deps({ adapterFor: () => spy }) });

    const row = await connectionOf(adminA, id);
    expect(row.accessTokenEncrypted).not.toContain(seen[0]);
    expect(row.refreshTokenEncrypted).not.toContain(seen[1]);
    await expect(
      decryptToken(row.accessTokenEncrypted ?? '', KEY),
    ).resolves.toBe(seen[0]);

    const log = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(JSON.stringify(log)).not.toContain(seen[0]);
    expect(JSON.stringify(log)).not.toContain(seen[1]);
  });

  it('should disconnect a Shopee shop, then reconnect it to the same platform shop', async () => {
    const id = await shopId('A Shopee');
    await connect(adminA, id);

    await disconnectShop(testDb.db, adminA, id, deps());
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'disconnected',
      accessTokenEncrypted: null,
    });

    expect(await connect(adminA, id)).toEqual({
      outcome: 'connected',
      shopId: id,
    });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
      externalShopId: 'shopee-1',
    });
  });

  it('should refuse a reconnect that returns a different Shopee shop', async () => {
    const id = await shopId('A Shopee');
    await connect(adminA, id);
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(platformConnection)
        .set({ status: 'expired' })
        .where(eq(platformConnection.shopId, id)),
    );

    const other: PlatformAdapter = {
      ...shopeeAdapter,
      exchangeCode: async (code, now) => {
        const result = await shopeeAdapter.exchangeCode(code, now);
        return {
          ...result,
          shops: [{ externalShopId: 'shopee-7', externalShopName: 'Other' }],
        };
      },
    };
    expect(
      await connect(adminA, id, { d: deps({ adapterFor: () => other }) }),
    ).toEqual({ outcome: 'different', shopId: id });
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'expired',
      externalShopId: 'shopee-1',
    });
  });

  it('should refuse a Shopee platform shop that another TopTop shop holds, and free it on disconnect', async () => {
    const [bShopee] = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx
        .insert(shop)
        .values({
          businessId: 'biz-b',
          name: 'B Shopee',
          platformCode: 'shopee',
          sourceCode: 'manual_entry',
        })
        .returning(),
    );
    const aId = await shopId('A Shopee');

    await connect(adminA, aId);
    expect(await connect(adminB, bShopee.id)).toEqual({
      outcome: 'taken',
      shopId: bShopee.id,
    });
    expect(
      await withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.select().from(platformConnection),
      ),
    ).toEqual([]);

    await disconnectShop(testDb.db, adminA, aId, deps());
    expect(await connect(adminB, bShopee.id)).toEqual({
      outcome: 'connected',
      shopId: bShopee.id,
    });
  });

  it('should renew a Shopee token that expires within 24 hours', async () => {
    const id = await shopId('A Shopee');
    await connect(adminA, id);

    clock = new Date(NOW.getTime() + 25 * HOUR);
    await refreshDueConnections(testDb.db, deps());

    const row = await connectionOf(adminA, id);
    expect(row.status).toBe('connected');
    expect(row.tokenExpiresAt?.getTime()).toBe(clock.getTime() + 48 * HOUR);
  });

  it('should set a Shopee connection to error with a cause, then renew it on the next run', async () => {
    const id = await shopId('A Shopee');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 25 * HOUR);

    const down: PlatformAdapter = {
      ...shopeeAdapter,
      refresh: async () => {
        throw new PlatformError('unavailable', 'timeout');
      },
    };
    await refreshDueConnections(testDb.db, deps({ adapterFor: () => down }));
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'error',
      lastError: 'renewal_failed',
    });

    await refreshDueConnections(testDb.db, deps());
    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'connected',
      lastError: null,
    });
  });

  it('should set a Shopee connection to expired with a cause when its refresh token ended', async () => {
    const id = await shopId('A Shopee');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 200 * 24 * HOUR);
    await refreshDueConnections(testDb.db, deps());

    expect(await connectionOf(adminA, id)).toMatchObject({
      status: 'expired',
      lastError: 'authorization_ended',
    });
  });
});

// The notice of connection issues (T-36, spec Q-CON-6): an Admin sees the names of
// the active shops whose connection is expired or in error, in this Business only.
describe('listConnectionIssues (T-36)', () => {
  const expireAll = async () => {
    clock = new Date(NOW.getTime() + 200 * 24 * HOUR);
    await refreshDueConnections(testDb.db, deps());
  };

  it('should list the active shops whose connection is expired, by name', async () => {
    await connect(adminA, await shopId('A TikTok'));
    await connect(adminA, await shopId('A Shopee'));
    await expireAll();

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual([
      'A Shopee',
      'A TikTok',
    ]);
  });

  it('should list a shop whose connection is in error, after a failed refresh', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    clock = new Date(NOW.getTime() + 25 * HOUR);
    const down: PlatformAdapter = {
      ...mockAdapter,
      refresh: async () => {
        throw new PlatformError('unavailable', 'timeout');
      },
    };
    await refreshDueConnections(testDb.db, deps({ adapterFor: () => down }));

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual(['A TikTok']);
  });

  it('should leave out a connected shop and a shop that was never connected', async () => {
    await connect(adminA, await shopId('A TikTok'));

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual([]);
  });

  it('should leave out a disconnected shop, since the Admin chose that state', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await disconnectShop(testDb.db, adminA, id, deps());

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual([]);
  });

  it('should leave out an inactive shop, which leaves every number (Q-SHOP-2)', async () => {
    const id = await shopId('A TikTok');
    await connect(adminA, id);
    await expireAll();
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.update(shop).set({ status: 'inactive' }).where(eq(shop.id, id)),
    );

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual([]);
  });

  it('should not list an expired shop of another Business', async () => {
    const other = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(shop),
    );
    await connect(adminB, other[0].id);
    await expireAll();

    expect(await listConnectionIssues(testDb.db, adminA)).toEqual([]);
    expect(await listConnectionIssues(testDb.db, adminB)).toEqual([
      other[0].name,
    ]);
  });

  it('should refuse a User, who never sees the notice', async () => {
    await expect(listConnectionIssues(testDb.db, userC)).rejects.toBeInstanceOf(
      ModuleAccessError,
    );
  });
});
