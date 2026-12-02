// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { member, memberPermission, user } from '../database/tables';

// Row-level security on `member_permission` (T-14 audit): a Business sees and
// writes only its own grants, also when the query forgets the Business filter.
// These run as the app role, so RLS is what is tested here, not app code.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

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
  await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.insert(memberPermission).values({
      businessId: 'biz-a',
      memberId: 'member-c',
      moduleCode: 'sales',
      levelCode: 'view',
    }),
  );
});

describe('member_permission row-level security', () => {
  it('should not return another Business grants, even with no filter on business_id', async () => {
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(memberPermission),
    );

    expect(rows).toEqual([]);
  });

  it('should return the own Business grants to its Admin', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(memberPermission),
    );

    expect(rows.map(row => row.memberId)).toEqual(['member-c']);
  });

  it('should return no grant rows with no Business context', async () => {
    const rows = await testDb.db.select().from(memberPermission);

    expect(rows).toEqual([]);
  });

  it('should reject a grant written into another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(memberPermission).values({
          businessId: 'biz-a',
          memberId: 'member-c',
          moduleCode: 'finance',
          levelCode: 'view',
        }),
      ),
    ).rejects.toThrow();
  });
});
