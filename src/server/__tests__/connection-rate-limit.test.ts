// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMockAdapter } from '../platform';
import { refuseOverCallbackLimit } from '../connections-api';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { shop } from '../database/tables';
import {
  ConnectionError,
  limitCallbackAttempt,
  startAuthorization,
  type ConnectionDeps,
} from '../connections';

// Connection rate limits (spec m2-shops-connections, Security baseline): starting
// a connection is limited to 10 per hour per Admin; the OAuth callback to 20 per
// minute per IP. Over the limit the answer is HTTP 429 (T-31A).

let testDb: TestDb;
const KEY = Buffer.alloc(32, 7).toString('base64');
const NOW = new Date('2026-12-04T10:00:00.000Z');

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const mockAdapter = createMockAdapter('tiktok_shop');
const deps: ConnectionDeps = {
  adapterFor: platform => (platform === 'tiktok_shop' ? mockAdapter : null),
  tokenKey: KEY,
  now: () => NOW,
};

// The HTTP status of a refused call, or null when it succeeded.
const refusal = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ConnectionError) return error.status;
    throw error;
  }
  return null;
};

const shopIdNamed = async (name: string) => {
  const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.select().from(shop),
  );
  const found = rows.find(row => row.name === name);
  if (!found) throw new Error(`seed shop ${name} not found`);
  return found.id;
};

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
});

describe('startAuthorization rate limit (10 starts per hour per Admin)', () => {
  it('should answer the 11th start by one Admin with 429', async () => {
    const id = await shopIdNamed('A TikTok');

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(
        await refusal(startAuthorization(testDb.db, adminA, id, deps)),
      ).toBeNull();
    }
    expect(await refusal(startAuthorization(testDb.db, adminA, id, deps))).toBe(
      429,
    );
  });
});

describe('limitCallbackAttempt (20 callbacks per minute per IP)', () => {
  it('should answer the 21st callback from one IP with 429', async () => {
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      expect(
        await refusal(limitCallbackAttempt(testDb.db, '198.51.100.7', NOW)),
      ).toBeNull();
    }
    expect(
      await refusal(limitCallbackAttempt(testDb.db, '198.51.100.7', NOW)),
    ).toBe(429);
  });

  it('should still serve another IP after one IP is over the limit', async () => {
    for (let attempt = 1; attempt <= 21; attempt += 1) {
      await refusal(limitCallbackAttempt(testDb.db, '198.51.100.7', NOW));
    }

    expect(
      await refusal(limitCallbackAttempt(testDb.db, '198.51.100.8', NOW)),
    ).toBeNull();
  });

  it('should reset the window one minute after its first callback', async () => {
    for (let attempt = 1; attempt <= 21; attempt += 1) {
      await refusal(limitCallbackAttempt(testDb.db, '198.51.100.7', NOW));
    }

    const later = new Date(NOW.getTime() + 61_000);
    expect(
      await refusal(limitCallbackAttempt(testDb.db, '198.51.100.7', later)),
    ).toBeNull();
  });
});

describe('callback limit before sign-in (unauthenticated callbacks count too)', () => {
  const callbackFrom = (ip: string) =>
    new Request('https://toptop.example.com/api/platform/callback?state=x', {
      headers: { 'cf-connecting-ip': ip },
    });

  it('should answer the 21st callback from one IP with 429 with no session', async () => {
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      expect(
        await refuseOverCallbackLimit(
          testDb.db,
          callbackFrom('203.0.113.9'),
          NOW,
        ),
      ).toBeNull();
    }
    const refused = await refuseOverCallbackLimit(
      testDb.db,
      callbackFrom('203.0.113.9'),
      NOW,
    );
    expect(refused?.status).toBe(429);
  });

  it('should still pass a callback from another IP', async () => {
    for (let attempt = 1; attempt <= 21; attempt += 1) {
      await refuseOverCallbackLimit(
        testDb.db,
        callbackFrom('203.0.113.9'),
        NOW,
      );
    }
    expect(
      await refuseOverCallbackLimit(
        testDb.db,
        callbackFrom('203.0.113.10'),
        NOW,
      ),
    ).toBeNull();
  });
});
