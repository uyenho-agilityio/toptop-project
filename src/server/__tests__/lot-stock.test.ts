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
import { listLots, splitStockIntoLots } from '../lots';
import {
  allocateOutflow,
  expiringItemCount,
  expiringSkuIds,
  writeOffExpiredLots,
} from '../lot-stock';
import { listInventoryItems } from '../inventory-items';
import { postManualMovement, stockFor } from '../stock-movements';

// Expired lots are written off once (T-68, spec m3-inventory Q-TRK-3). The write-off is a
// damage line with reason "expired", dated the expiry day, against the lot it empties. It
// runs again without posting anything more.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const PRODUCT_ID = '00000000-0000-4000-8000-0000000000a1';
const SKU_ID = '00000000-0000-4000-8000-0000000000b1';
const TODAY = '2026-12-11';

// The expired write-off lines of the item, read as the Business (row-level security applies).
const expiredLines = () =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select()
      .from(stockMovement)
      .where(eq(stockMovement.reasonCode, 'expired')),
  );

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

  await postManualMovement(testDb.db, adminA, {
    skuId: SKU_ID,
    movementType: 'receipt',
    unitCost: 100_000,
    quantity: 10,
    reasonCode: 'supplier_short',
    effectiveDate: '2026-12-01',
  });
  await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
    { lotCode: 'LOT-OLD', expiresOn: '2026-12-10', quantity: 4 },
    { lotCode: 'LOT-NEW', expiresOn: '2027-06-30', quantity: 6 },
  ]);
});

describe('writeOffExpiredLots', () => {
  it('should write off the balance of an expired lot and keep the stock of the others', async () => {
    await writeOffExpiredLots(testDb.db, adminA, SKU_ID, TODAY);

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(6);
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.map(lot => [lot.lotCode, lot.quantity])).toEqual([
      ['LOT-OLD', 0],
      ['LOT-NEW', 6],
    ]);
  });

  it('should post the write-off as a damage line with reason expired, dated the expiry day', async () => {
    await writeOffExpiredLots(testDb.db, adminA, SKU_ID, TODAY);

    const lines = await expiredLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      movementType: 'damage',
      quantity: -4,
      effectiveDate: '2026-12-10',
    });
  });

  it('should write nothing more when run again', async () => {
    await writeOffExpiredLots(testDb.db, adminA, SKU_ID, TODAY);
    await writeOffExpiredLots(testDb.db, adminA, SKU_ID, TODAY);

    const lines = await expiredLines();
    expect(lines).toHaveLength(1);
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(6);
  });

  it('should leave a lot that expires today alone', async () => {
    await writeOffExpiredLots(testDb.db, adminA, SKU_ID, '2026-12-10');

    expect(await expiredLines()).toHaveLength(0);
  });
});

describe('allocateOutflow', () => {
  it('should write off expired lots, then take the quantity from the lots still in date', async () => {
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    const newLotId = lots.find(lot => lot.lotCode === 'LOT-NEW')?.id;

    const plan = await allocateOutflow(testDb.db, adminA, SKU_ID, 7, TODAY);

    expect(plan).toEqual({
      allocations: [{ lotId: newLotId, quantity: 6 }],
      shortfall: 1,
    });
    expect(await expiredLines()).toHaveLength(1);
  });
});

describe('damage on a lot item', () => {
  it('should take the damaged units from the soonest lot still in date', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(product)
        .set({ trackingMode: 'lot' })
        .where(eq(product.id, PRODUCT_ID)),
    );

    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'damage',
      quantity: -3,
      reasonCode: 'damaged_in_transit',
      effectiveDate: TODAY,
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(3);
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.find(lot => lot.lotCode === 'LOT-NEW')?.quantity).toBe(3);
  });
});

describe('count and adjustment on a lot item', () => {
  const lotIdOf = async (lotCode: string) =>
    (await listLots(testDb.db, adminA, SKU_ID)).find(
      lot => lot.lotCode === lotCode,
    )?.id as string;

  beforeEach(async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(product)
        .set({ trackingMode: 'lot' })
        .where(eq(product.id, PRODUCT_ID)),
    );
  });

  it('should adjust only the chosen lot by the signed quantity', async () => {
    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'adjustment',
      quantity: 2,
      reasonCode: 'found_on_recount',
      effectiveDate: TODAY,
      lotId: await lotIdOf('LOT-NEW'),
    });

    // Reading the lot list first writes off the lot that expired on 10 December: 10 - 4 + 2.
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(8);
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.find(lot => lot.lotCode === 'LOT-NEW')?.quantity).toBe(8);
  });

  it('should count the chosen lot to the figure counted, posting the difference', async () => {
    await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 4,
      reasonCode: 'found_on_recount',
      effectiveDate: TODAY,
      lotId: await lotIdOf('LOT-NEW'),
    });

    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.find(lot => lot.lotCode === 'LOT-NEW')?.quantity).toBe(4);
  });

  it('should count a new lot entered with its details, creating the lot and recording the count', async () => {
    const line = await postManualMovement(testDb.db, adminA, {
      skuId: SKU_ID,
      movementType: 'count',
      quantity: 3,
      reasonCode: 'found_on_recount',
      effectiveDate: TODAY,
      lot: { lotCode: 'LOT-COUNTED-NEW', expiresOn: '2027-03-31' },
    });

    expect(line.movementType).toBe('count');
    expect(line.quantity).toBe(3);
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.find(lot => lot.lotCode === 'LOT-COUNTED-NEW')?.quantity).toBe(
      3,
    );
  });

  it('should refuse to list the lots of an item that is not in this Business', async () => {
    await expect(
      listLots(testDb.db, adminA, '00000000-0000-4000-8000-000000000000'),
    ).rejects.toThrow('Item not found');
  });

  it('should write off an expired lot once when two reads run at the same time', async () => {
    await Promise.all([
      listLots(testDb.db, adminA, SKU_ID),
      listLots(testDb.db, adminA, SKU_ID),
    ]);

    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.find(lot => lot.lotCode === 'LOT-OLD')?.quantity).toBe(0);
    expect(await expiredLines()).toHaveLength(1);
  });

  it('should refuse a count or adjustment of a lot item that names no lot', async () => {
    await expect(
      postManualMovement(testDb.db, adminA, {
        skuId: SKU_ID,
        movementType: 'adjustment',
        quantity: 2,
        reasonCode: 'found_on_recount',
        effectiveDate: TODAY,
      }),
    ).rejects.toThrow('Choose the lot');
  });
});

describe('listLots', () => {
  it('should write off an expired lot the first time the lot list is read', async () => {
    const lots = await listLots(testDb.db, adminA, SKU_ID);

    expect(lots.find(lot => lot.lotCode === 'LOT-OLD')?.quantity).toBe(0);
    expect(await expiredLines()).toHaveLength(1);
  });
});

describe('expiringItemCount', () => {
  it('should count the items with stock in a lot expiring within the window', async () => {
    // LOT-NEW expires 201 days after 11 December 2026: outside a 200-day window, inside 210.
    expect(await expiringItemCount(testDb.db, adminA, TODAY, 200)).toBe(0);
    expect(await expiringItemCount(testDb.db, adminA, TODAY, 210)).toBe(1);
  });
});

describe('expiringSkuIds', () => {
  it('should flag an item holding stock in a lot that has already expired', async () => {
    const flagged = await expiringSkuIds(testDb.db, adminA, TODAY, 200);

    expect(flagged).toEqual([SKU_ID]);
  });
});

describe('listInventoryItems expiring lot flag', () => {
  it('should mark the item whose lot is expiring or expired', async () => {
    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.items[0]).toMatchObject({ id: SKU_ID, hasExpiringLot: true });
  });
});
