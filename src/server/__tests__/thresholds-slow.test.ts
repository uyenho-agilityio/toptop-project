// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadSlowThresholds } from '../thresholds';

// The slow-selling thresholds (T-52, plan S2). A Business with no row reads the defaults 3, 30%
// and 90 days; a saved row is read for its own Business only.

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
    slowMinOrders: 9,
    slowDropRate: 0.5,
    slowCoverDays: 60,
  });
  await testDb.actAsApp();
});

describe('loadSlowThresholds', () => {
  it('should return the defaults when the Business has no row', async () => {
    const thresholds = await loadSlowThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ minOrders: 3, dropRate: 0.3, coverDays: 90 });
  });

  it('should never read another Business row', async () => {
    const thresholds = await loadSlowThresholds(testDb.db, scopeA);

    expect(thresholds.minOrders).toBe(3);
  });

  it('should return the saved row for its own Business', async () => {
    const thresholds = await loadSlowThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds).toEqual({ minOrders: 9, dropRate: 0.5, coverDays: 60 });
  });
});
