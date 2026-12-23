// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadProblemThresholds } from '../thresholds';

// The products-with-problems thresholds (T-53, design-t53.md choice 6). A Business with no row
// reads the defaults 10 orders, 30% drop, 10% cancel or return and 7 days of cover; a saved row is
// read for its own Business only.

let testDb: TestDb;

const scopeA = { businessId: 'biz-a', userId: 'user-a' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate threshold, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(threshold).values({
    businessId: 'biz-b',
    problemMinOrders: 4,
    problemDropRate: 0.5,
    problemReturnRate: 0.2,
    problemCoverDays: 14,
  });
  await testDb.actAsApp();
});

describe('loadProblemThresholds', () => {
  it('should return the defaults when the Business has no row', async () => {
    const thresholds = await loadProblemThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({
      minOrders: 10,
      dropRate: 0.3,
      returnRate: 0.1,
      coverDays: 7,
    });
  });

  it('should return the saved row for its own Business', async () => {
    const thresholds = await loadProblemThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds).toEqual({
      minOrders: 4,
      dropRate: 0.5,
      returnRate: 0.2,
      coverDays: 14,
    });
  });

  it('should keep the slow-selling values of a row separate', async () => {
    const thresholds = await loadProblemThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds.dropRate).toBe(0.5);
  });
});
