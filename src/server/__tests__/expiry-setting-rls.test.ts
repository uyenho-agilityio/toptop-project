// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { expirySetting } from '../database/tables';

// Row-level security on the expiry warning window (T-68, spec m3-inventory Q-TRK-3, Q-FND-2).
// A Business reads and writes only its own setting row.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate expiry_setting, reorder_setting, listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  await testDb.db.insert(expirySetting).values([
    { businessId: 'biz-a', warnDays: 30 },
    { businessId: 'biz-b', warnDays: 60 },
  ]);
  await testDb.actAsApp();
});

describe('expiry_setting: row-level security', () => {
  it('should show a Business only its own warning window', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(expirySetting),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
  });

  it('should not change another Business warning window', async () => {
    // Row-level security hides the other Business's row, so the update matches nothing.
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(expirySetting)
        .set({ warnDays: 7 })
        .where(eq(expirySetting.businessId, 'biz-b')),
    );

    await testDb.client.exec('reset role;');
    const rows = await testDb.db.select().from(expirySetting);
    expect(rows.find(row => row.businessId === 'biz-b')?.warnDays).toBe(60);
    await testDb.actAsApp();
  });
});
