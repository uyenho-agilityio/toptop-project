// @vitest-environment node
import { desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  listing,
  listingComponent,
  member,
  product,
  shop,
  sku,
  stockLocation,
  stockMovement,
  unitCostEstimate,
  user,
} from '../database/tables';
import { ModuleAccessError } from '../module-access';
import { postManualMovement } from '../stock-movements';
import {
  createEstimate,
  createEstimatesOnImport,
  editEstimate,
  getEstimateOf,
} from '../unit-cost-estimate';
import { dataChangeLog } from '../database/tables';

// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5,
// P-VAL-6). Expected figures are worked out by hand from the listing prices below.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let shopA = '';

// A product of Business A with one item, tracked by the given mode.
const seedItem = (code: string, trackingMode: 'quantity' | 'lot' | 'serial') =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: code, trackingMode })
      .returning({ id: product.id });
    const [item] = await tx
      .insert(sku)
      .values({
        businessId,
        productId: created.id,
        code,
        unit: 'cai',
        status: 'active',
      })
      .returning({ id: sku.id });
    return item.id;
  });

// A linked listing with the given price, made of the given items, each with its quantity.
const seedListing = (
  platformSkuId: string,
  price: string,
  components: { skuId: string; quantity: number }[],
) =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [row] = await tx
      .insert(listing)
      .values({
        businessId,
        shopId: shopA,
        platformSkuId,
        name: platformSkuId,
        status: 'linked',
        raw: { price },
      })
      .returning({ id: listing.id });
    await tx.insert(listingComponent).values(
      components.map(component => ({
        businessId,
        listingId: row.id,
        skuId: component.skuId,
        quantity: component.quantity,
      })),
    );
  });

// Opening stock with no unit cost: a count line of the given quantity, no value. Written as the
// owner, because a lot or serial item needs its lot or serial lines, which this seam does not use.
const openingStock = async (skuId: string, quantity: number) => {
  await testDb.client.exec('reset role;');
  const [location] = await testDb.db
    .insert(stockLocation)
    .values({ businessId: 'biz-a', name: 'Default', isDefault: true })
    .returning({ id: stockLocation.id });
  await testDb.db.insert(stockMovement).values({
    businessId: 'biz-a',
    skuId,
    locationId: location.id,
    movementType: 'count',
    quantity,
    effectiveDate: '2026-12-01',
    createdBy: 'user-a',
  });
  await testDb.db
    .update(sku)
    .set({ unpricedQuantity: quantity })
    .where(eq(sku.id, skuId));
  await testDb.actAsApp();
};

const itemValue = (skuId: string) =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({
        stockValue: sku.stockValue,
        unpricedQuantity: sku.unpricedQuantity,
      })
      .from(sku)
      .where(eq(sku.id, skuId))
      .then(rows => rows[0]),
  );

const revaluationValues = () =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({ value: stockMovement.value, quantity: stockMovement.quantity })
      .from(stockMovement)
      .where(eq(stockMovement.movementType, 'revaluation'))
      .orderBy(desc(stockMovement.value)),
  );

const runImport = () =>
  withBusiness(testDb.db, adminA, context =>
    createEstimatesOnImport(context, shopA),
  );

const estimates = () =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({
        skuId: unitCostEstimate.skuId,
        unitCost: unitCostEstimate.unitCost,
        source: unitCostEstimate.source,
        comboDivisor: unitCostEstimate.comboDivisor,
        listingPrice: unitCostEstimate.listingPrice,
        supersededAt: unitCostEstimate.supersededAt,
      })
      .from(unitCostEstimate),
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
    truncate unit_cost_estimate, listing_component, listing, stock_movement, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  await testDb.actAsApp();
});

describe('createEstimatesOnImport', () => {
  it('should value the units with no cost at the estimate on import', async () => {
    const skuId = await seedItem('AO-05', 'quantity');
    await openingStock(skuId, 5);
    await seedListing('P-5', '250000', [{ skuId, quantity: 1 }]);

    await runImport();

    expect(await itemValue(skuId)).toEqual({
      stockValue: 1_250_000,
      unpricedQuantity: 0,
    });
    expect(await revaluationValues()).toEqual([
      { value: 1_250_000, quantity: 0 },
    ]);
  });

  it('should estimate a quantity item from its listing price, once', async () => {
    const skuId = await seedItem('AO-01', 'quantity');
    await openingStock(skuId, 5);
    await seedListing('P-1', '250000', [{ skuId, quantity: 1 }]);

    await runImport();
    await runImport();

    expect(await estimates()).toEqual([
      {
        skuId,
        unitCost: 250_000,
        source: 'listing_price',
        comboDivisor: null,
        listingPrice: 250_000,
        supersededAt: null,
      },
    ]);
  });

  it('should divide the combo listing price by N for each base item', async () => {
    const skuId = await seedItem('KEM-01', 'quantity');
    await openingStock(skuId, 9);
    await seedListing('P-2', '300000', [{ skuId, quantity: 3 }]);

    await runImport();

    expect(await estimates()).toEqual([
      {
        skuId,
        unitCost: 100_000,
        source: 'listing_price_divided',
        comboDivisor: 3,
        listingPrice: 300_000,
        supersededAt: null,
      },
    ]);
  });

  it('should create no estimate for a lot-tracked item', async () => {
    const skuId = await seedItem('LOT-01', 'lot');
    await openingStock(skuId, 5);
    await seedListing('P-3', '250000', [{ skuId, quantity: 1 }]);

    await runImport();

    expect(await estimates()).toEqual([]);
  });

  it('should create no estimate for a serial-tracked item', async () => {
    const skuId = await seedItem('SER-01', 'serial');
    await openingStock(skuId, 5);
    await seedListing('P-4', '250000', [{ skuId, quantity: 1 }]);

    await runImport();

    expect(await estimates()).toEqual([]);
  });
});

describe('editEstimate', () => {
  it('should change the unit cost and write one change-log entry with the old and new figures', async () => {
    const skuId = await seedItem('AO-09', 'quantity');
    await openingStock(skuId, 5);
    await seedListing('P-9', '250000', [{ skuId, quantity: 1 }]);
    await runImport();
    const [estimate] = await estimates();

    await editEstimate(testDb.db, adminA, { skuId, unitCost: 240_000 });
    expect((await estimates())[0].unitCost).toBe(240_000);
    expect(estimate.unitCost).toBe(250_000);
    // Five units on hand carry the estimate: the change moves their value by 5 x -10 000.
    expect(await itemValue(skuId)).toEqual({
      stockValue: 1_200_000,
      unpricedQuantity: 0,
    });
    expect(await revaluationValues()).toEqual([
      { value: 1_250_000, quantity: 0 },
      { value: -50_000, quantity: 0 },
    ]);

    const entries = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ before: dataChangeLog.before, after: dataChangeLog.after })
        .from(dataChangeLog)
        .where(eq(dataChangeLog.recordType, 'unit_cost_estimate')),
    );
    expect(entries).toEqual([
      { before: { unitCost: 250_000 }, after: { unitCost: 240_000 } },
    ]);
  });
});

describe('revaluation on the first receipt', () => {
  it('should revalue the units on hand from the estimate to the receipt cost and keep the estimate', async () => {
    const skuId = await seedItem('AO-07', 'quantity');
    await openingStock(skuId, 5);
    await seedListing('P-7', '250000', [{ skuId, quantity: 1 }]);
    await runImport();

    await postManualMovement(testDb.db, adminA, {
      skuId,
      movementType: 'receipt',
      unitCost: 200_000,
      quantity: 3,
      reasonCode: 'supplier_short',
      effectiveDate: '2026-12-10',
    });

    // 5 units x (200 000 - 250 000) = -250 000; the 3 new units are 3 x 200 000.
    expect(await itemValue(skuId)).toEqual({
      stockValue: 1_600_000,
      unpricedQuantity: 0,
    });
    expect(await revaluationValues()).toEqual([
      { value: 1_250_000, quantity: 0 },
      { value: -250_000, quantity: 0 },
    ]);
    const [kept] = await estimates();
    expect(kept.unitCost).toBe(250_000);
    expect(kept.supersededAt).not.toBeNull();
  });

  it('should keep the cost of units sold before the first receipt when the units on hand are revalued', async () => {
    const skuId = await seedItem('AO-08', 'quantity');
    await openingStock(skuId, 5);
    await seedListing('P-8', '250000', [{ skuId, quantity: 1 }]);
    await runImport();

    await postManualMovement(testDb.db, adminA, {
      skuId,
      movementType: 'damage',
      reasonCode: 'damaged_in_transit',
      quantity: -2,
      effectiveDate: '2026-12-08',
    });
    await postManualMovement(testDb.db, adminA, {
      skuId,
      movementType: 'receipt',
      unitCost: 200_000,
      quantity: 3,
      reasonCode: 'supplier_short',
      effectiveDate: '2026-12-10',
    });

    // The 2 damaged units left at the estimate: 2 x 250 000 = -500 000, and that line stays as booked.
    const damaged = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ value: stockMovement.value })
        .from(stockMovement)
        .where(eq(stockMovement.movementType, 'damage')),
    );
    expect(damaged).toEqual([{ value: -500_000 }]);
    // Revaluation covers the 3 units left on hand: 3 x (200 000 - 250 000) = -150 000.
    // Stock: 1 250 000 - 500 000 + 3 x 200 000 - 150 000 = 1 200 000.
    expect(await revaluationValues()).toEqual([
      { value: 1_250_000, quantity: 0 },
      { value: -150_000, quantity: 0 },
    ]);
    expect(await itemValue(skuId)).toEqual({
      stockValue: 1_200_000,
      unpricedQuantity: 0,
    });
  });
});

describe('getEstimateOf', () => {
  it('should return the open estimate with its source and the listing price it came from', async () => {
    const skuId = await seedItem('AO-11', 'quantity');
    await openingStock(skuId, 3);
    await seedListing('P-11', '300000', [{ skuId, quantity: 3 }]);
    await runImport();

    expect(
      await withBusiness(testDb.db, adminA, context =>
        getEstimateOf(context, skuId),
      ),
    ).toEqual({
      unitCost: 100_000,
      source: 'listing_price_divided',
      comboDivisor: 3,
      listingPrice: 300_000,
    });
  });

  it('should return nothing for an item with no open estimate', async () => {
    const skuId = await seedItem('AO-12', 'quantity');

    expect(
      await withBusiness(testDb.db, adminA, context =>
        getEstimateOf(context, skuId),
      ),
    ).toBeNull();
  });
});

describe('the Admin only rule', () => {
  const userU = { businessId: 'biz-a', userId: 'user-u' };

  beforeEach(async () => {
    await testDb.client.exec('reset role;');
    await testDb.db
      .insert(user)
      .values({ id: 'user-u', name: 'User U', email: 'user-u@example.com' });
    await testDb.db.insert(member).values({
      id: 'member-u',
      organizationId: 'biz-a',
      userId: 'user-u',
      role: 'user',
    });
    await testDb.actAsApp();
  });

  it('should refuse a User the read of the estimate', async () => {
    const skuId = await seedItem('AO-09', 'quantity');
    await expect(
      withBusiness(testDb.db, userU, context => getEstimateOf(context, skuId)),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });

  it('should refuse a User the change of the estimate', async () => {
    const skuId = await seedItem('AO-10', 'quantity');
    await expect(
      editEstimate(testDb.db, userU, { skuId, unitCost: 1 }),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });

  it('should refuse a User the creation of an estimate', async () => {
    const skuId = await seedItem('AO-14', 'quantity');

    await expect(
      createEstimate(testDb.db, userU, { skuId, unitCost: 100 }),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});

describe('createEstimate', () => {
  it('should create the first estimate by hand, value the units with no cost, and write one change-log entry', async () => {
    const skuId = await seedItem('AO-11', 'quantity');
    await openingStock(skuId, 4);

    await createEstimate(testDb.db, adminA, { skuId, unitCost: 200_000 });

    expect(await estimates()).toEqual([
      expect.objectContaining({
        skuId,
        unitCost: 200_000,
        source: 'manual',
      }),
    ]);
    expect(await itemValue(skuId)).toEqual({
      stockValue: 800_000,
      unpricedQuantity: 0,
    });
    const entries = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ action: dataChangeLog.action })
        .from(dataChangeLog)
        .where(eq(dataChangeLog.recordType, 'unit_cost_estimate')),
    );
    expect(entries).toEqual([{ action: 'unit_cost_estimate.create' }]);
  });

  it('should refuse a second estimate for an item that already has one', async () => {
    const skuId = await seedItem('AO-12', 'quantity');
    await createEstimate(testDb.db, adminA, { skuId, unitCost: 100 });

    await expect(
      createEstimate(testDb.db, adminA, { skuId, unitCost: 200 }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse an estimate for a lot-tracked item', async () => {
    const skuId = await seedItem('AO-13', 'lot');

    await expect(
      createEstimate(testDb.db, adminA, { skuId, unitCost: 100 }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
