// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { claimWindow, dataChangeLog } from '../database/tables';

// The database checks of the claim tables (T-143, migration 0057): the platform list, the hours
// range, and the change-log record type `claim`. Written as the table owner, before RLS applies.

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
    truncate claim, claim_window, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
});

describe('claim table checks', () => {
  it('should refuse a platform outside the platform list', async () => {
    await expect(
      testDb.db
        .insert(claimWindow)
        .values({ businessId: 'biz-a', platformCode: 'lazada', hours: 24 }),
    ).rejects.toThrow();
  });

  it('should refuse hours outside 1 to 720', async () => {
    await expect(
      testDb.db
        .insert(claimWindow)
        .values({ businessId: 'biz-a', platformCode: 'shopee', hours: 721 }),
    ).rejects.toThrow();
  });

  it('should accept the claim record type in the change log', async () => {
    await expect(
      testDb.db.insert(dataChangeLog).values({
        businessId: 'biz-a',
        actorUserId: 'user-a',
        action: 'claim.mark',
        recordType: 'claim',
        recordId: 'order-1',
      }),
    ).resolves.not.toThrow();
  });
});
