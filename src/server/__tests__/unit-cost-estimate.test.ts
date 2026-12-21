// @vitest-environment node
import { eq } from 'drizzle-orm';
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
  product,
  shop,
  sku,
  stockLocation,
  stockMovement,
  unitCostEstimate,
} from '../database/tables';
import { createEstimatesOnImport, editEstimate } from '../unit-cost-estimate';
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
  await testDb.actAsApp();
};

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
