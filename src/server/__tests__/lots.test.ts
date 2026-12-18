// @vitest-environment node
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
  user,
} from '../database/tables';
import {
  assertTrackingModeChange,
  listLots,
  LotError,
  splitStockIntoLots,
} from '../lots';
import { postManualMovement, stockFor } from '../stock-movements';

// Lots of a lot-tracked product (T-67, spec m3-inventory Q-TRK-2, Q-TRK-4, P-STK-3).
// Every test runs as the app role, so RLS is in force, as in production. Expected figures
// are worked out by hand from the rules.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_ID = '00000000-0000-4000-8000-0000000000a1';
const SKU_ID = '00000000-0000-4000-8000-0000000000b1';

const receipt = (quantity: number) => ({
  skuId: SKU_ID,
  movementType: 'receipt' as const,
  unitCost: 100_000,
  quantity,
  reasonCode: 'supplier_short' as const,
  effectiveDate: '2026-12-01',
});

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
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_ID, businessId: 'biz-a', name: 'Ao so mi' });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
  });
  await testDb.actAsApp();
});

describe('splitStockIntoLots', () => {
  it('should split the stock on hand into lots and keep the stock figure unchanged', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
      { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 4 },
      { lotCode: 'LOT-B', expiresOn: '2027-03-31', quantity: 6 },
    ]);

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(10);
    expect(
      (await listLots(testDb.db, adminA, SKU_ID)).map(lot => [
        lot.lotCode,
        lot.quantity,
      ]),
    ).toEqual([
      ['LOT-B', 6],
      ['LOT-A', 4],
    ]);
  });

  it('should refuse a split whose lots do not add up to the stock on hand', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      splitStockIntoLots(testDb.db, adminA, SKU_ID, [
        { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 4 },
      ]),
    ).rejects.toMatchObject({ status: 400 });
    expect(await listLots(testDb.db, adminA, SKU_ID)).toEqual([]);
  });

  it('should generate a lot code when the code is left empty', async () => {
    await postManualMovement(testDb.db, adminA, receipt(3));

    await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
      { expiresOn: '2027-06-30', quantity: 3 },
    ]);

    const [lot] = await listLots(testDb.db, adminA, SKU_ID);
    expect(lot.lotCode).toMatch(/^LOT-\d{6}-[A-Z2-9]{4}$/);
  });

  it('should refuse a split of another Business item with not found', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      splitStockIntoLots(testDb.db, adminB, SKU_ID, [
        { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 },
      ]),
    ).rejects.toMatchObject({ status: 404 });
    expect(await listLots(testDb.db, adminA, SKU_ID)).toEqual([]);
  });

  it('should refuse a split by a User who cannot change stock', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      splitStockIntoLots(testDb.db, userC, SKU_ID, [
        { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 },
      ]),
    ).rejects.toBeInstanceOf(LotError);
  });
});

describe('assertTrackingModeChange', () => {
  it('should refuse lot tracking while the stock on hand is not split into lots', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      assertTrackingModeChange(testDb.db, adminA, PRODUCT_ID, 'lot'),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse a tracking mode change of another Business product with not found', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      assertTrackingModeChange(testDb.db, adminB, PRODUCT_ID, 'lot'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should allow lot tracking once the stock on hand is split into lots', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));
    await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
      { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 },
    ]);

    await expect(
      assertTrackingModeChange(testDb.db, adminA, PRODUCT_ID, 'lot'),
    ).resolves.toBeUndefined();
  });

  it('should refuse serial tracking while the product has stock on hand', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));

    await expect(
      assertTrackingModeChange(testDb.db, adminA, PRODUCT_ID, 'serial'),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should allow switching from lot back to quantity and keep the old lots', async () => {
    await postManualMovement(testDb.db, adminA, receipt(10));
    await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
      { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 },
    ]);

    await expect(
      assertTrackingModeChange(testDb.db, adminA, PRODUCT_ID, 'quantity'),
    ).resolves.toBeUndefined();
    expect(await listLots(testDb.db, adminA, SKU_ID)).toHaveLength(1);
  });
});
