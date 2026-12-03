// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { dataChangeLog } from '../database/tables';
import { assertNoSecrets, recordChange } from '../change-log';

// The change log helper (T-08, Q-LOG-1): one entry per change, in the caller's
// transaction, and never a token, secret, password or hash.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
});

describe('recordChange', () => {
  it('should write the entry with the Business, the actor and the changed fields', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordChange(context, {
        action: 'member.access_changed',
        recordType: 'member',
        recordId: 'member-a',
        before: { module: 'sales', level: 'none' },
        after: { module: 'sales', level: 'view' },
      }),
    );

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      businessId: 'biz-a',
      actorUserId: 'user-a',
      action: 'member.access_changed',
      recordType: 'member',
      recordId: 'member-a',
      before: { module: 'sales', level: 'none' },
      after: { module: 'sales', level: 'view' },
    });
  });

  it('should store no before value when the change creates a record', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordChange(context, {
        action: 'invitation.created',
        recordType: 'invitation',
        recordId: 'invite-new',
        after: { email: 'new@example.com' },
      }),
    );

    const [row] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select()
        .from(dataChangeLog)
        .where(eq(dataChangeLog.recordId, 'invite-new')),
    );

    expect(row.before).toBeNull();
  });

  it('should refuse an entry with a token key and write nothing', async () => {
    await expect(
      withBusiness(testDb.db, adminA, context =>
        recordChange(context, {
          action: 'invitation.created',
          recordType: 'invitation',
          recordId: 'invite-x',
          after: { email: 'x@example.com', tokenHash: 'abc' },
        }),
      ),
    ).rejects.toThrow(/tokenHash/);

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(rows).toEqual([]);
  });
});

describe('assertNoSecrets', () => {
  it('should accept plain business values', () => {
    expect(() =>
      assertNoSecrets({ name: 'A TikTok', status: 'active', count: 3 }),
    ).not.toThrow();
  });

  it('should refuse a secret-looking key at any depth', () => {
    expect(() => assertNoSecrets({ shop: { accessToken: 'x' } })).toThrow(
      /accessToken/,
    );
    expect(() => assertNoSecrets({ items: [{ clientSecret: 'x' }] })).toThrow(
      /clientSecret/,
    );
    expect(() => assertNoSecrets({ password: 'x' })).toThrow(/password/);
  });

  it('should accept null for a missing side of the change', () => {
    expect(() => assertNoSecrets(null)).not.toThrow();
  });
});
