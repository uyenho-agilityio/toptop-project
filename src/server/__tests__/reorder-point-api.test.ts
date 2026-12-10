// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, user } from '../database/tables';
import { ModuleAccessError } from '../module-access';
import { getReorderWindow, setReorderWindow } from '../reorder-point';

// The reorder window the Admin picks (T-69, spec m3-inventory Q-ROP-1). Reading it is open
// to the Business; setting it is Admin only, checked on the server.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate reorder_setting, listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // A User of Business A, who is not an Admin. Seeded as the owner, before the app role runs.
  await testDb.db
    .insert(user)
    .values({ id: 'user-c', name: 'User C', email: 'user-c@example.com' });
  await testDb.db
    .insert(member)
    .values({
      id: 'member-c',
      organizationId: 'biz-a',
      userId: 'user-c',
      role: 'user',
    });
  await testDb.actAsApp();
});

describe('reorder window', () => {
  it('should read 30 days when the Business has not set one', async () => {
    const windowDays = await getReorderWindow(testDb.db, adminA);

    expect(windowDays).toBe(30);
  });

  it('should save the window an Admin picks for the whole Business', async () => {
    await setReorderWindow(testDb.db, adminA, 60);

    expect(await getReorderWindow(testDb.db, adminA)).toBe(60);
    expect(await getReorderWindow(testDb.db, userC)).toBe(60);
  });

  it('should refuse to change the window for a User who is not an Admin', async () => {
    const error = await setReorderWindow(testDb.db, userC, 7).catch(
      caught => caught,
    );

    expect(error).toBeInstanceOf(ModuleAccessError);
    expect(error.status).toBe(403);
    expect(await getReorderWindow(testDb.db, adminA)).toBe(30);
  });
});
