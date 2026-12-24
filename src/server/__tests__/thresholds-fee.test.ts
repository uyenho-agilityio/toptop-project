// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadFeeThresholds } from '../thresholds';

// The fee check tolerances (T-144, spec m4-finance Q-FEE-2 and Q-THR-1). A Business with no row
// reads the defaults: 2 percentage points and 5,000 VND. A saved row is read for its own Business only.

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
    feeTolerancePoints: 0.03,
    feeToleranceVnd: 8000,
  });
  await testDb.actAsApp();
});

describe('loadFeeThresholds', () => {
  it('should return the 2 point and 5,000 VND defaults when the Business has no row', async () => {
    const thresholds = await loadFeeThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ tolerancePoints: 0.02, toleranceVnd: 5000 });
  });

  it('should return the saved tolerances for its own Business', async () => {
    const thresholds = await loadFeeThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds).toEqual({ tolerancePoints: 0.03, toleranceVnd: 8000 });
  });
});
