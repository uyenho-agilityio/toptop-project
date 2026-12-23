// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadMatrixThresholds } from '../thresholds';

// The growth and margin matrix target (T-142, spec Q-SAL-8). A Business with no row reads the
// default, 10%; a saved row is read for its own Business only.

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
    marginTarget: 0.15,
  });
  await testDb.actAsApp();
});

describe('loadMatrixThresholds', () => {
  it('should return the 10% default when the Business has no row', async () => {
    const thresholds = await loadMatrixThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ marginTarget: 0.1 });
  });

  it('should return the saved target for its own Business', async () => {
    const thresholds = await loadMatrixThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds).toEqual({ marginTarget: 0.15 });
  });

  it('should not read the saved target of another Business', async () => {
    const thresholds = await loadMatrixThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ marginTarget: 0.1 });
  });
});
