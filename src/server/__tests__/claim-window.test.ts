// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { claimWindow, dataChangeLog, member, user } from '../database/tables';
import { loadClaimWindows, saveClaimWindow } from '../claim-window';

// The Response window per platform (T-143, spec Q-CLM-2). A platform with no row reads 24 hours;
// a saved row is read for its own Business only; only an Admin saves, and each save is logged.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const memberA = { businessId: 'biz-a', userId: 'user-c' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate claim_window, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values({ id: 'user-c', name: 'Sales C', email: 'sales-c@example.com' });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  await testDb.db.insert(claimWindow).values({
    businessId: 'biz-b',
    platformCode: 'shopee',
    hours: 72,
  });
  await testDb.actAsApp();
});

describe('loadClaimWindows', () => {
  it('should return 24 hours for each platform when the Business has no row', async () => {
    const windows = await loadClaimWindows(testDb.db, adminA);

    expect(windows).toEqual({ tiktok_shop: 24, shopee: 24 });
  });

  it('should not read the saved window of another Business', async () => {
    const windows = await loadClaimWindows(testDb.db, adminA);

    expect(windows.shopee).toBe(24);
  });
});

describe('saveClaimWindow', () => {
  it('should save the window of the platform for the Admin Business', async () => {
    const windows = await saveClaimWindow(testDb.db, adminA, 'tiktok_shop', 48);

    expect(windows).toEqual({ tiktok_shop: 48, shopee: 24 });
  });

  it('should log the change with its old and new hours', async () => {
    await saveClaimWindow(testDb.db, adminA, 'tiktok_shop', 48);

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(rows).toEqual([
      expect.objectContaining({
        action: 'claim_window.update',
        recordType: 'claim',
        recordId: 'tiktok_shop',
        after: { hours: 48 },
      }),
    ]);
  });

  it('should refuse a save by a member who is not an Admin', async () => {
    await expect(
      saveClaimWindow(testDb.db, memberA, 'tiktok_shop', 48),
    ).rejects.toThrow();
  });

  it('should refuse hours outside 1 to 720', async () => {
    await expect(
      saveClaimWindow(testDb.db, adminA, 'tiktok_shop', 0),
    ).rejects.toThrow();
  });
});
