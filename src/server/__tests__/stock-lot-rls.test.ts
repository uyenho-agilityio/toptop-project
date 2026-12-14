// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { product, sku, stockLot } from '../database/tables';
import { listLots } from '../lots';

// Row-level security on stock lots (T-67, spec m3-inventory Q-FND-2). A Business sees only
// its own lots, and the app role can read and add lots but never change or remove one.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';
const LOT_A = '00000000-0000-4000-8000-0000000000e1';
const PRODUCT_B = '00000000-0000-4000-8000-0000000000a2';
const SKU_B = '00000000-0000-4000-8000-0000000000b2';
const LOT_B = '00000000-0000-4000-8000-0000000000e2';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_lot, stock_movement, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_A, businessId: 'biz-a', name: 'Ao A' });
  await testDb.db.insert(sku).values({
    id: SKU_A,
    businessId: 'biz-a',
    productId: PRODUCT_A,
    code: 'A-01',
    unit: 'cai',
  });
  await testDb.db.insert(stockLot).values({
    id: LOT_A,
    businessId: 'biz-a',
    skuId: SKU_A,
    lotCode: 'LOT-A1',
    expiresOn: '2027-06-30',
  });
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_B, businessId: 'biz-b', name: 'Ao B' });
  await testDb.db.insert(sku).values({
    id: SKU_B,
    businessId: 'biz-b',
    productId: PRODUCT_B,
    code: 'B-01',
    unit: 'cai',
  });
  await testDb.db.insert(stockLot).values({
    id: LOT_B,
    businessId: 'biz-b',
    skuId: SKU_B,
    lotCode: 'LOT-B1',
    expiresOn: '2027-06-30',
  });
  await testDb.actAsApp();
});

describe('stock_lot: row-level security', () => {
  it('should show a Business only its own lots', async () => {
    const seenByB = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(stockLot),
    );
    const seenByA = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockLot),
    );

    expect(seenByB.map(lot => lot.lotCode)).toEqual(['LOT-B1']);
    expect(seenByA.map(lot => lot.lotCode)).toEqual(['LOT-A1']);
  });

  it('should not let an Admin of one Business read the lots of another', async () => {
    await expect(listLots(testDb.db, adminA, SKU_B)).rejects.toThrow(
      'Item not found',
    );
    const seenByA = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockLot),
    );
    expect(seenByA.map(lot => lot.lotCode)).not.toContain('LOT-B1');
  });

  it('should refuse a lot written under another Business id', async () => {
    const attempt = withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.insert(stockLot).values({
        businessId: 'biz-a',
        skuId: SKU_A,
        lotCode: 'LOT-X',
        expiresOn: '2027-06-30',
      }),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/row-level security/),
      }),
    });
  });

  it('should refuse an update of a lot, even by its own Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(stockLot)
        .set({ lotCode: 'LOT-CHANGED' })
        .where(eq(stockLot.id, LOT_A)),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/permission denied/),
      }),
    });
  });

  it('should refuse a delete of a lot, even by its own Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.delete(stockLot).where(eq(stockLot.id, LOT_A)),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/permission denied/),
      }),
    });
  });
});
