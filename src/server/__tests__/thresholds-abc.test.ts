// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { threshold } from '../database/tables';
import { loadAbcThresholds } from '../thresholds';

// The ABC thresholds (T-141, spec Q-SAL-7). A Business with no row reads the defaults, 80% for A
// and 15% for B; a saved row is read for its own Business only.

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
    abcAShare: 0.7,
    abcBShare: 0.2,
  });
  await testDb.actAsApp();
});

describe('loadAbcThresholds', () => {
  it('should return the defaults when the Business has no row', async () => {
    const thresholds = await loadAbcThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ aShare: 0.8, bShare: 0.15 });
  });

  it('should return the saved row for its own Business', async () => {
    const thresholds = await loadAbcThresholds(testDb.db, {
      businessId: 'biz-b',
      userId: 'user-b',
    });

    expect(thresholds).toEqual({ aShare: 0.7, bShare: 0.2 });
  });

  it('should not read the saved row of another Business', async () => {
    const thresholds = await loadAbcThresholds(testDb.db, scopeA);

    expect(thresholds).toEqual({ aShare: 0.8, bShare: 0.15 });
  });
});
