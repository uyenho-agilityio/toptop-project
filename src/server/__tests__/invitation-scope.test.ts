// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member } from '../database/tables';
import { invitationScopeFor } from '../invitations';

// The Business an account acts in (invitationScopeFor, spec Q-AUTH-6: one Business
// per account in M1). When the rows say an account belongs to two Businesses, the
// Business it joined first is chosen, so the same account always gets the same one.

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
    truncate data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
});

describe('invitationScopeFor', () => {
  it('should return the Business of the account membership', async () => {
    const scope = await invitationScopeFor(testDb.db, 'user-a');

    expect(scope).toEqual({ businessId: 'biz-a', userId: 'user-a' });
  });

  it('should return the Business the account joined first when it belongs to two', async () => {
    await testDb.client.exec('reset role;');
    await testDb.db.insert(member).values({
      id: 'member-a-earlier',
      organizationId: 'biz-b',
      userId: 'user-a',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    await testDb.actAsApp();

    const scope = await invitationScopeFor(testDb.db, 'user-a');

    expect(scope.businessId).toBe('biz-b');
  });

  it('should refuse an account with no Business membership', async () => {
    await expect(
      invitationScopeFor(testDb.db, 'user-with-no-business'),
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});
