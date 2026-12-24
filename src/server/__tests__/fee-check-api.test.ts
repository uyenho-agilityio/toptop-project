// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, user } from '../database/tables';
import { getFeeCheckRoute } from '../fee-check-api';

// The fee check route (T-144). The database is the test database, so the Admin list, the
// refusal of a non-Admin and the refusal of an account with no Business are checked through the
// route itself. The period errors are checked before any database access.

const feeCheckUrl = (query: string) =>
  new URL(`https://toptop.example/api/fee-check?${query}`);
const VALID = 'from=2026-11-10&to=2026-11-16';

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member, session, shop, organization, "user", sales_order, order_line, settlement_line, cost_setting cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-u', name: 'Plain User', email: 'user@example.com' },
    { id: 'user-none', name: 'No Business', email: 'none@example.com' },
  ]);
  await testDb.db.insert(member).values({
    id: 'member-u',
    organizationId: 'biz-a',
    userId: 'user-u',
    role: 'user',
  });
  await testDb.actAsApp();
});

describe('getFeeCheckRoute', () => {
  it('should answer 400 when the period has no to date', async () => {
    const response = await getFeeCheckRoute(
      testDb.db,
      'user-a',
      feeCheckUrl('from=2026-11-10'),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 400 when the period is a day that does not exist', async () => {
    const response = await getFeeCheckRoute(
      testDb.db,
      'user-a',
      feeCheckUrl('from=2026-13-45&to=2026-11-16'),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 200 with the flagged list for an Admin', async () => {
    const response = await getFeeCheckRoute(
      testDb.db,
      'user-a',
      feeCheckUrl(VALID),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.rows).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('should answer 403 for a person who is not an Admin', async () => {
    const response = await getFeeCheckRoute(
      testDb.db,
      'user-u',
      feeCheckUrl(VALID),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'Only an Admin can open the fee check',
    });
  });

  it('should answer 403 for an account with no Business', async () => {
    const response = await getFeeCheckRoute(
      testDb.db,
      'user-none',
      feeCheckUrl(VALID),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'No Business for this account',
    });
  });
});
