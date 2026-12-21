// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { listLots } from '../lots';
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
  listMovements,
  postManualMovement,
  reverseMovement,
  stockFor,
  StockMovementError,
} from '../stock-movements';

// Stock movements (T-72, spec m3-inventory). Every test runs as the app role, so RLS is in
// force, as in production. Expected figures are worked out by hand from the rules.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

const PRODUCT_ID = '00000000-0000-4000-8000-0000000000a1';
const SKU_ID = '00000000-0000-4000-8000-0000000000b1';
const OTHER_SKU_ID = '00000000-0000-4000-8000-0000000000b2';

const receipt = (quantity: number, effectiveDate = '2026-12-01') => ({
  skuId: SKU_ID,
  movementType: 'receipt' as const,
  unitCost: 100_000,
  quantity,
  reasonCode: 'supplier_short' as const,
  effectiveDate,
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
  await testDb.db.insert(sku).values([
    {
      id: SKU_ID,
      businessId: 'biz-a',
      productId: PRODUCT_ID,
      code: 'AO-01',
      unit: 'cai',
    },
    {
      id: OTHER_SKU_ID,
      businessId: 'biz-a',
      productId: PRODUCT_ID,
      code: 'AO-02',
      unit: 'cai',
    },
  ]);
  await testDb.actAsApp();
});

describe('postManualMovement', () => {
  it('should add a receipt to the stock figure', async () => {
    await postManualMovement(testDb.db, adminA, receipt(5));

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(5);
  });

  it('should take damaged goods out of the stock figure', async () => {
    await postManualMovement(testDb.db, adminA, receipt(5));
    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'damage',
      quantity: -2,
      reasonCode: 'damaged_in_transit',
      effectiveDate: '2026-12-02',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(3);
  });

  it('should set the stock to the counted figure by posting the difference', async () => {
    await postManualMovement(testDb.db, adminA, receipt(3));
    const count = await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 10,
      effectiveDate: '2026-12-03',
    });

    // The count line holds the difference, 10 counted minus 3 on hand, so the sum is 10.
    expect(count.quantity).toBe(7);
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(10);
  });

  it('should refuse a manual movement from a User', async () => {
    const attempt = postManualMovement(testDb.db, userC, receipt(5));

    await expect(attempt).rejects.toBeInstanceOf(StockMovementError);
    await expect(attempt).rejects.toMatchObject({ status: 403 });
  });
});

describe('reverseMovement', () => {
  it('should post an opposite line and keep the original line', async () => {
    const original = await postManualMovement(testDb.db, adminA, receipt(5));

    const reversal = await reverseMovement(testDb.db, adminA, original.id, {
      reasonCode: 'other',
      note: 'Entered on the wrong item',
    });

    expect(reversal.quantity).toBe(-5);
    expect(reversal.reversesMovementId).toBe(original.id);
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(0);
    const history = await listMovements(testDb.db, adminA, SKU_ID);
    expect(history).toHaveLength(2);
  });

  it('should refuse a reversal from a User, and leave the stock unchanged', async () => {
    const original = await postManualMovement(testDb.db, adminA, receipt(5));

    const attempt = reverseMovement(testDb.db, userC, original.id, {
      reasonCode: 'lost',
    });

    await expect(attempt).rejects.toMatchObject({ status: 403 });
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(5);
  });

  it('should refuse "Other" without a note when reversing a line', async () => {
    const original = await postManualMovement(testDb.db, adminA, receipt(5));

    const attempt = reverseMovement(testDb.db, adminA, original.id, {
      reasonCode: 'other',
      note: '   ',
    });

    await expect(attempt).rejects.toMatchObject({ status: 400 });
    expect(await listMovements(testDb.db, adminA, SKU_ID)).toHaveLength(1);
  });
});

describe('revaluation movement type (T-157)', () => {
  const insertRevaluation = async (movementType: string) => {
    // The default location is created by the first movement, as the app role.
    await postManualMovement(testDb.db, adminA, receipt(1));
    await testDb.client.exec('reset role;');
    const [location] = await testDb.db
      .select({ id: stockLocation.id })
      .from(stockLocation)
      .where(eq(stockLocation.businessId, 'biz-a'));
    await testDb.db.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId: SKU_ID,
      locationId: location.id,
      movementType,
      quantity: 0,
      value: -50_000,
      effectiveDate: '2026-12-02',
      createdBy: 'user-a',
    });
  };

  it('should accept a revaluation line with quantity 0 and a signed value', async () => {
    await insertRevaluation('revaluation');
    // Read as the owner: the ledger row is checked here, not the RLS read path.
    const rows = await testDb.db
      .select({
        movementType: stockMovement.movementType,
        quantity: stockMovement.quantity,
        value: stockMovement.value,
      })
      .from(stockMovement)
      .where(eq(stockMovement.movementType, 'revaluation'));
    expect(rows).toEqual([
      { movementType: 'revaluation', quantity: 0, value: -50_000 },
    ]);
  });

  it('should refuse a movement type the ledger does not know', async () => {
    await expect(insertRevaluation('bogus_type')).rejects.toThrow();
  });
});

describe('listMovements', () => {
  it('should list the movements of one item, newest effective date first', async () => {
    await postManualMovement(testDb.db, adminA, receipt(5, '2026-12-01'));
    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'damage',
      quantity: -1,
      reasonCode: 'lost',
      effectiveDate: '2026-12-05',
    });
    await postManualMovement(testDb.db, adminA, {
      skuId: OTHER_SKU_ID,
      movementType: 'receipt',
      unitCost: 100_000,
      quantity: 9,
      reasonCode: 'supplier_short',
      effectiveDate: '2026-12-06',
    });

    const history = await listMovements(testDb.db, adminA, SKU_ID);

    expect(history.map(row => row.movementType)).toEqual(['damage', 'receipt']);
  });
});

describe('postManualMovement with a lot (T-67)', () => {
  const setTrackingMode = async (trackingMode: 'quantity' | 'lot') => {
    await testDb.client.exec('reset role;');
    await testDb.db
      .update(product)
      .set({ trackingMode })
      .where(eq(product.id, PRODUCT_ID));
    await testDb.actAsApp();
  };

  it('should record a receipt into a new lot with its expiry date', async () => {
    await setTrackingMode('lot');

    await postManualMovement(testDb.db, adminA, {
      ...receipt(6),
      lot: { lotCode: 'LOT-N1', expiresOn: '2027-05-31' },
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(6);
    expect(
      (await listLots(testDb.db, adminA, SKU_ID)).map(lot => [
        lot.lotCode,
        lot.expiresOn,
        lot.quantity,
      ]),
    ).toEqual([['LOT-N1', '2027-05-31', 6]]);
  });

  it('should add a receipt to an existing lot with the same code', async () => {
    await setTrackingMode('lot');
    await postManualMovement(testDb.db, adminA, {
      ...receipt(6),
      lot: { lotCode: 'LOT-N1', expiresOn: '2027-05-31' },
    });

    await postManualMovement(testDb.db, adminA, {
      ...receipt(4),
      lot: { lotCode: 'lot-n1', expiresOn: '2027-05-31' },
    });

    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.map(lot => lot.quantity)).toEqual([10]);
  });

  it('should generate a lot code when the code is left empty', async () => {
    await setTrackingMode('lot');

    await postManualMovement(testDb.db, adminA, {
      ...receipt(3),
      lot: { expiresOn: '2027-05-31' },
    });

    const [lot] = await listLots(testDb.db, adminA, SKU_ID);
    expect(lot.lotCode).toMatch(/^LOT-\d{6}-[A-Z2-9]{4}$/);
  });

  it('should refuse a lot receipt without an expiry date', async () => {
    await setTrackingMode('lot');

    await expect(
      postManualMovement(testDb.db, adminA, {
        ...receipt(6),
        // @ts-expect-error the expiry date is missing on purpose
        lot: { lotCode: 'LOT-N1' },
      }),
    ).rejects.toThrow();
  });

  it('should refuse a receipt into an existing lot with another expiry date', async () => {
    await setTrackingMode('lot');
    await postManualMovement(testDb.db, adminA, {
      ...receipt(6),
      lot: { lotCode: 'LOT-N1', expiresOn: '2027-05-31' },
    });

    await expect(
      postManualMovement(testDb.db, adminA, {
        ...receipt(4),
        lot: { lotCode: 'LOT-N1', expiresOn: '2027-09-30' },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse a receipt without a lot for a product tracked by lot', async () => {
    await setTrackingMode('lot');

    await expect(
      postManualMovement(testDb.db, adminA, receipt(6)),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse a lot on a product that is not tracked by lot', async () => {
    await expect(
      postManualMovement(testDb.db, adminA, {
        ...receipt(6),
        lot: { lotCode: 'LOT-N1', expiresOn: '2027-05-31' },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('reverseMovement of a lot receipt (T-67)', () => {
  it('should take the reversed quantity back out of the same lot', async () => {
    await testDb.client.exec('reset role;');
    await testDb.db
      .update(product)
      .set({ trackingMode: 'lot' })
      .where(eq(product.id, PRODUCT_ID));
    await testDb.actAsApp();
    const original = await postManualMovement(testDb.db, adminA, {
      ...receipt(6),
      lot: { lotCode: 'LOT-R1', expiresOn: '2027-05-31' },
    });

    await reverseMovement(testDb.db, adminA, original.id, {
      reasonCode: 'damaged_in_transit',
    });

    const [lot] = await listLots(testDb.db, adminA, SKU_ID);
    expect(lot.quantity).toBe(0);
  });
});
