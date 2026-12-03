// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { dataChangeLog, member, user } from '../database/tables';
import { listChangeLog } from '../change-log-query';

// The Admin's view of the change log (T-08): own Business only, newest first,
// filtered by record type and date range in the Business time zone, 50 per page.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

const row = (
  businessId: string,
  createdAt: string,
  overrides: Partial<typeof dataChangeLog.$inferInsert> = {},
) => ({
  businessId,
  actorUserId: businessId === 'biz-a' ? 'user-a' : 'user-b',
  action: 'invitation.created',
  recordType: 'invitation' as const,
  recordId: `rec-${createdAt}`,
  after: { email: 'x@example.com' },
  createdAt: new Date(createdAt),
  ...overrides,
});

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

// Seeds rows as the superuser, so RLS does not get in the way of the setup.
const seed = async (rows: ReturnType<typeof row>[]) => {
  await testDb.client.exec('reset role;');
  await testDb.db.insert(dataChangeLog).values(rows);
  await testDb.actAsApp();
};

const list = (
  filter: Parameters<typeof listChangeLog>[2] = {},
  scope = adminA,
) => listChangeLog(testDb.db, scope, filter);

describe('listChangeLog', () => {
  it('should return only the own Business entries', async () => {
    await seed([
      row('biz-a', '2026-12-03T01:00:00Z'),
      row('biz-b', '2026-12-03T02:00:00Z'),
    ]);

    const page = await list();

    expect(page.entries.map(entry => entry.recordId)).toEqual([
      'rec-2026-12-03T01:00:00Z',
    ]);
  });

  it('should return the newest entries first', async () => {
    await seed([
      row('biz-a', '2026-12-03T01:00:00Z'),
      row('biz-a', '2026-12-03T03:00:00Z'),
      row('biz-a', '2026-12-03T02:00:00Z'),
    ]);

    const page = await list();

    expect(page.entries.map(entry => entry.recordId)).toEqual([
      'rec-2026-12-03T03:00:00Z',
      'rec-2026-12-03T02:00:00Z',
      'rec-2026-12-03T01:00:00Z',
    ]);
  });

  it('should filter by record type', async () => {
    await seed([
      row('biz-a', '2026-12-03T01:00:00Z'),
      row('biz-a', '2026-12-03T02:00:00Z', {
        recordType: 'member',
        action: 'member.removed',
      }),
    ]);

    const page = await list({ recordType: 'member' });

    expect(page.entries.map(entry => entry.action)).toEqual(['member.removed']);
  });

  it('should include both ends of the date range in the Business time zone', async () => {
    // Asia/Ho_Chi_Minh is UTC+7: 2026-12-02 23:59 local is 16:59 UTC on the 2nd.
    await seed([
      row('biz-a', '2026-12-02T16:59:59Z'),
      row('biz-a', '2026-12-02T17:00:00Z'),
      row('biz-a', '2026-12-03T16:59:59Z'),
      row('biz-a', '2026-12-03T17:00:00Z'),
    ]);

    const page = await list({ from: '2026-12-03', to: '2026-12-03' });

    expect(page.entries.map(entry => entry.createdAt)).toEqual([
      '2026-12-03T16:59:59.000Z',
      '2026-12-02T17:00:00.000Z',
    ]);
  });

  it('should return 50 entries per page and say when another page exists', async () => {
    const rows = Array.from({ length: 51 }, (_, index) =>
      row(
        'biz-a',
        new Date(Date.UTC(2026, 11, 1) + index * 60_000).toISOString(),
      ),
    );
    await seed(rows);

    const first = await list({ page: 1 });
    const second = await list({ page: 2 });

    expect(first.entries).toHaveLength(50);
    expect(first.hasNext).toBe(true);
    expect(second.entries).toHaveLength(1);
    expect(second.hasNext).toBe(false);
  });

  it('should refuse the list to a User', async () => {
    await expect(list({}, userC)).rejects.toThrow();
  });
});
