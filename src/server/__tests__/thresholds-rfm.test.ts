// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadRfmThresholds } from '../thresholds';

// The RFM cut-offs on the Business threshold row (T-151, spec m4-customers Q-CUS-5).
// Each column maps to one cut-off; each value is between 1 and 5 by a check constraint.

// user-a is the Admin of Business A from the shared seed.
const scope = { businessId: 'biz-a', userId: 'user-a' };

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
    truncate threshold, member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line cascade;
  `);
  await seedTwoBusinesses(testDb.db);
});

describe('loadRfmThresholds', () => {
  it('should map each threshold column to its cut-off', async () => {
    await testDb.db.insert(threshold).values({
      businessId: 'biz-a',
      rfmChampionRecency: 5,
      rfmChampionFrequency: 3,
      rfmLoyalFrequency: 2,
      rfmAtRiskRecency: 4,
      rfmAtRiskFrequency: 1,
      rfmLostRecency: 2,
      rfmLostFrequency: 5,
    });
    await testDb.actAsApp();

    expect(await loadRfmThresholds(testDb.db, scope)).toEqual({
      championRecency: 5,
      championFrequency: 3,
      loyalFrequency: 2,
      atRiskRecency: 4,
      atRiskFrequency: 1,
      lostRecency: 2,
      lostFrequency: 5,
    });
  });

  it('should use the spec defaults when the Business has no threshold row', async () => {
    await testDb.actAsApp();

    expect(await loadRfmThresholds(testDb.db, scope)).toEqual({
      championRecency: 4,
      championFrequency: 4,
      loyalFrequency: 4,
      atRiskRecency: 2,
      atRiskFrequency: 3,
      lostRecency: 1,
      lostFrequency: 2,
    });
  });

  it('should refuse a cut-off outside 1 to 5 at the database', async () => {
    await expect(
      testDb.db.insert(threshold).values({
        businessId: 'biz-a',
        rfmLostFrequency: 6,
      }),
    ).rejects.toThrow();
  });
});
