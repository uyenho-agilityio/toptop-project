// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { reorderSetting } from '../database/tables';

// Row-level security on the reorder window setting (T-69, spec m3-inventory Q-ROP-1,
// Q-FND-2). A Business reads and writes only its own setting row.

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
    truncate reorder_setting, listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  await testDb.db.insert(reorderSetting).values([
    { businessId: 'biz-a', windowDays: 30 },
    { businessId: 'biz-b', windowDays: 60 },
  ]);
  await testDb.actAsApp();
});

describe('reorder_setting: row-level security', () => {
  it('should show a Business only its own window setting', async () => {
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(reorderSetting),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-a']);
  });

  it('should not change another Business window setting', async () => {
    // Row-level security hides the other Business's row, so the update matches nothing.
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(reorderSetting)
        .set({ windowDays: 7 })
        .where(eq(reorderSetting.businessId, 'biz-b')),
    );

    // The other Business's row is unchanged.
    await testDb.client.exec('reset role;');
    const rows = await testDb.db.select().from(reorderSetting);
    expect(rows.find(row => row.businessId === 'biz-b')?.windowDays).toBe(60);
    await testDb.actAsApp();
  });
});
