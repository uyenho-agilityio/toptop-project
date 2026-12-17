// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { orderListSearchSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, memberPermission, user } from '../database/tables';
import { loadOrderListPage, OrderListForbiddenError } from '../order-list-api';

// The order list needs the Sales module (spec Q-AUTH-9, T-54 criterion: a User without
// Sales permission gets 403). Proven here with two members of one Business: one with a
// Sales grant, one without.

let testDb: TestDb;
const query = orderListSearchSchema.parse({});

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-sales', name: 'Sales User', email: 'sales@example.com' },
    { id: 'user-none', name: 'No Grant', email: 'none@example.com' },
  ]);
  await testDb.db.insert(member).values([
    {
      id: 'member-sales',
      organizationId: 'biz-a',
      userId: 'user-sales',
      role: 'user',
    },
    {
      id: 'member-none',
      organizationId: 'biz-a',
      userId: 'user-none',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-sales',
    moduleCode: 'sales',
    levelCode: 'view',
  });
});

describe('loadOrderListPage', () => {
  it('should return the page for a User who has the Sales grant', async () => {
    const page = await loadOrderListPage(
      testDb.db,
      {
        businessId: 'biz-a',
        userId: 'user-sales',
      },
      query,
    );
    expect(page).toMatchObject({ total: 0, page: 1, pageSize: 20, rows: [] });
  });

  it('should refuse a User without the Sales grant with OrderListForbiddenError', async () => {
    await expect(
      loadOrderListPage(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-none' },
        query,
      ),
    ).rejects.toBeInstanceOf(OrderListForbiddenError);
  });
});
