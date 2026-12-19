// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  memberPermission,
  product,
  sku,
  stockLocation,
  stockMovement,
  user,
} from '../database/tables';
import {
  postManualMovement,
  reverseMovement,
  stockFor,
} from '../stock-movements';

// Value on outflows (T-79, seam 5, P-VAL-1, P-VAL-4). Units that leave take the average cost
// by the spec rounding rule; a reversal gives the value back. Figures are worked out by hand.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const PRODUCT_ID = '00000000-0000-4000-8000-0000000000a1';
const SKU_ID = '00000000-0000-4000-8000-0000000000b1';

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
  await testDb.db
    .insert(user)
    .values([{ id: 'user-c', name: 'User C', email: 'user-c@example.com' }]);
  await testDb.db.insert(member).values([
    {
      id: 'member-c',
      organizationId: 'biz-a',
      userId: 'user-c',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'inventory',
    levelCode: 'view',
  });
  await testDb.db.insert(product).values({
    id: PRODUCT_ID,
    businessId: 'biz-a',
    name: 'Ao so mi',
  });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
  });
  await testDb.actAsApp();
});

const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

const skuRow = () =>
  asSuperuser(async () => {
    const [row] = await testDb.db
      .select({
        stockValue: sku.stockValue,
        unpricedQuantity: sku.unpricedQuantity,
      })
      .from(sku)
      .where(eq(sku.id, SKU_ID));
    return row;
  });

const ledgerValues = () =>
  asSuperuser(async () =>
    testDb.db
      .select({ value: stockMovement.value })
      .from(stockMovement)
      .where(eq(stockMovement.skuId, SKU_ID)),
  );

// Puts priced stock on hand before the test, as a receipt with its value would.
const seedPricedStock = (quantity: number, value: number) =>
  asSuperuser(async () => {
    const [location] = await testDb.db
      .insert(stockLocation)
      .values({ businessId: 'biz-a', name: 'Default', isDefault: true })
      .returning({ id: stockLocation.id });
    await testDb.db.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId: SKU_ID,
      locationId: location.id,
      movementType: 'receipt',
      quantity,
      effectiveDate: '2026-12-01',
      createdBy: 'user-a',
      value,
    });
    await testDb.db
      .update(sku)
      .set({ stockValue: value })
      .where(eq(sku.id, SKU_ID));
  });

const damage = (quantity: number, effectiveDate = '2026-12-02') => ({
  skuId: SKU_ID,
  movementType: 'damage' as const,
  quantity,
  reasonCode: 'damaged_in_transit' as const,
  effectiveDate,
});

describe('outflow value', () => {
  it('should take the average cost out of the stock value when units leave', async () => {
    // 10 units worth 100: 4 units leave at 10 each by round(100 x 4 / 10) = 40.
    await seedPricedStock(10, 100);

    await postManualMovement(testDb.db, adminA, damage(-4));

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(6);
    expect(await skuRow()).toMatchObject({ stockValue: 60 });
  });

  it('should value the last units with the exact remainder, so no value drifts', async () => {
    // 10 units worth 100 with 3 out at 30; the remaining 7 units leave with the 70 left.
    await seedPricedStock(10, 100);
    await postManualMovement(testDb.db, adminA, damage(-3));

    await postManualMovement(testDb.db, adminA, damage(-7, '2026-12-03'));

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(0);
    expect(await skuRow()).toMatchObject({ stockValue: 0 });
  });

  it('should record only the known value for units that leave beyond priced stock', async () => {
    // 2 priced units worth 20 and 5 leave: only the 2 priced units carry value (20).
    await seedPricedStock(2, 20);

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'other_issue',
      quantity: -5,
      reasonCode: 'lost',
      effectiveDate: '2026-12-02',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(-3);
    expect(await skuRow()).toMatchObject({ stockValue: 0 });
  });

  it('should give the value back when an outflow is reversed', async () => {
    await seedPricedStock(10, 100);
    const outflow = await postManualMovement(testDb.db, adminA, damage(-4));

    await reverseMovement(testDb.db, adminA, outflow.id, {
      reasonCode: 'damaged_in_transit',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(10);
    expect(await skuRow()).toMatchObject({ stockValue: 100 });
  });

  it('should value a count that finds less stock at the average (D4)', async () => {
    // 10 units worth 100 are counted at 6: the 4 missing units leave at 40 (P-VAL-1).
    await seedPricedStock(10, 100);

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 6,
      effectiveDate: '2026-12-03',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(6);
    expect(await skuRow()).toMatchObject({
      stockValue: 60,
      unpricedQuantity: 0,
    });
  });

  it('should count extra units found by a count as units with no cost yet (D4)', async () => {
    // 10 priced units are counted at 12: the 2 found units carry no cost yet.
    await seedPricedStock(10, 100);

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 12,
      effectiveDate: '2026-12-03',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(12);
    expect(await skuRow()).toMatchObject({
      stockValue: 100,
      unpricedQuantity: 2,
    });
  });

  it('should value a manual receipt at its unit cost (T-27)', async () => {
    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'receipt',
      unitCost: 100_000,
      quantity: 5,
      reasonCode: 'supplier_short',
      effectiveDate: '2026-12-01',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(5);
    expect(await skuRow()).toMatchObject({
      stockValue: 500_000,
      unpricedQuantity: 0,
    });
    expect(await ledgerValues()).toEqual([{ value: 500_000 }]);
  });
});
