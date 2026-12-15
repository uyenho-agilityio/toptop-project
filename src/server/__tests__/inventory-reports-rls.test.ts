// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { product, sku } from '../database/tables';
import { listMovementHistory, listStockReport } from '../inventory-reports';

// Business (tenant) isolation of the Reports tab (T-75, spec m3-inventory Q-FND-2). Each list
// reads only the caller's Business: another Business's movements and items never appear, even
// when the search text matches them.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';

const filter = { page: 1, pageSize: 15 };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_movement, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  await testDb.db.insert(product).values({
    id: PRODUCT_A,
    businessId: 'biz-a',
    name: 'Ao rieng cua A',
  });
  await testDb.db.insert(sku).values({
    id: SKU_A,
    businessId: 'biz-a',
    productId: PRODUCT_A,
    code: 'A-ONLY-01',
    unit: 'cai',
  });
  await testDb.client.exec(`
    insert into stock_location (business_id, name, is_default)
      values ('biz-a', 'Default', true), ('biz-b', 'Default', true);
    insert into stock_movement (id, business_id, sku_id, location_id, movement_type, quantity, effective_date, created_by)
      values ('00000000-0000-4000-8000-0000000000c1', 'biz-a', '${SKU_A}',
        (select id from stock_location where business_id = 'biz-a'),
        'receipt', 5, '2026-12-01', 'user-a');
  `);
  await testDb.actAsApp();
});

describe('inventory reports: row-level security', () => {
  it('should not show another Business movements in the movement history', async () => {
    const history = await listMovementHistory(testDb.db, adminB, filter);

    expect(history.rows).toEqual([]);
    expect(history.paging.total).toBe(0);
  });

  it('should not match another Business item by its name in the movement search', async () => {
    const history = await listMovementHistory(testDb.db, adminB, {
      ...filter,
      q: 'rieng cua A',
    });

    expect(history.rows).toEqual([]);
  });

  it('should not match another Business item by its code in the movement search', async () => {
    const history = await listMovementHistory(testDb.db, adminB, {
      ...filter,
      q: 'A-ONLY',
    });

    expect(history.rows).toEqual([]);
  });

  it('should show a Business its own movements in the movement history', async () => {
    const history = await listMovementHistory(testDb.db, adminA, filter);

    expect(history.paging.total).toBe(1);
    expect(history.rows[0].skuId).toBe(SKU_A);
  });

  it('should not list another Business items in a stock report', async () => {
    // Business A has no stock on hand in this seed, so its item is in the low-stock list.
    const report = await listStockReport(testDb.db, adminB, {
      section: 'low',
      windowDays: 30,
      page: 1,
      pageSize: 15,
    });

    expect(report.rows.map(row => row.skuId)).not.toContain(SKU_A);
  });
});
