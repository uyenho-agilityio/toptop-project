// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { product, sku, stockMovement } from '../database/tables';
import { listMovements, stockFor } from '../stock-movements';

// Row-level security on the stock ledger (T-72, spec m3-inventory Q-STK-2, Q-FND-2).
// A Business sees only its own lines, and the app role cannot change or remove a posted line.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const PRODUCT_B = '00000000-0000-4000-8000-0000000000a2';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';
const SKU_B = '00000000-0000-4000-8000-0000000000b2';
const LINE_A = '00000000-0000-4000-8000-0000000000c1';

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
  await testDb.db.insert(product).values([
    { id: PRODUCT_A, businessId: 'biz-a', name: 'Ao A' },
    { id: PRODUCT_B, businessId: 'biz-b', name: 'Ao B' },
  ]);
  await testDb.db.insert(sku).values([
    {
      id: SKU_A,
      businessId: 'biz-a',
      productId: PRODUCT_A,
      code: 'A-01',
      unit: 'cai',
    },
    {
      id: SKU_B,
      businessId: 'biz-b',
      productId: PRODUCT_B,
      code: 'B-01',
      unit: 'cai',
    },
  ]);
  await testDb.client.exec(`
    insert into stock_location (business_id, name, is_default)
      values ('biz-a', 'Default', true), ('biz-b', 'Default', true);
    insert into stock_movement (id, business_id, sku_id, location_id, movement_type, quantity, effective_date, created_by)
      values ('${LINE_A}', 'biz-a', '${SKU_A}',
        (select id from stock_location where business_id = 'biz-a'),
        'receipt', 5, '2026-12-01', 'user-a');
  `);
  await testDb.actAsApp();
});

describe('stock_movement: row-level security', () => {
  it('should show a Business only its own lines', async () => {
    const seenByB = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(stockMovement),
    );

    expect(seenByB).toEqual([]);
  });

  it('should not count another Business lines in its stock figure', async () => {
    expect(await stockFor(testDb.db, adminB, SKU_A)).toBe(0);
    expect(await stockFor(testDb.db, adminA, SKU_A)).toBe(5);
  });

  it('should not list another Business movement history', async () => {
    expect(await listMovements(testDb.db, adminB, SKU_A)).toEqual([]);
  });

  it('should refuse an update of a posted line, even by its own Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(stockMovement)
        .set({ quantity: 99 })
        .where(eq(stockMovement.id, LINE_A)),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/permission denied/),
      }),
    });
  });

  it('should refuse a delete of a posted line, even by its own Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.delete(stockMovement).where(eq(stockMovement.id, LINE_A)),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/permission denied/),
      }),
    });
  });

  it('should refuse a line written under another Business id', async () => {
    // Business B tries to post a line that names Business A: the row-level policy's check
    // refuses it, whatever the other columns say.
    const attempt = withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.insert(stockMovement).values({
        businessId: 'biz-a',
        skuId: SKU_A,
        locationId: '00000000-0000-4000-8000-0000000000d1',
        movementType: 'receipt',
        quantity: 9,
        effectiveDate: '2026-12-01',
        createdBy: 'user-b',
      }),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/row-level security/),
      }),
    });
  });

  it('should enable and force row-level security on both stock tables', async () => {
    await testDb.client.exec('reset role;');
    const { rows } = await testDb.client.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class
       where relname in ('stock_location', 'stock_movement') order by relname`,
    );
    await testDb.actAsApp();

    expect(rows).toEqual([
      {
        relname: 'stock_location',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
      {
        relname: 'stock_movement',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
    ]);
  });
});
