// @vitest-environment node
import { asc, eq } from 'drizzle-orm';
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
  stockMovement,
} from '../database/tables';
import {
  createItemsFromListings,
  previewCreateItems,
  recordPlatformListings,
} from '../listings';

// The create action (Q-MAP-4): the shop owner creates one item per product line of the shop
// (PRODUCT_LINES) for the pending platform products that match it. Every platform product of a
// line is linked to that one item. Names with no line, and combos, create nothing. A run only
// adds: existing items and confirmed products are not changed, and a second run adds nothing.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let shopA = '';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  await testDb.actAsApp();
});

// An active item of Business A: its product named as given, and its code.
const seedItem = (productName: string, code: string) =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: productName })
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

const importLines = (
  lines: { platformSkuId: string; sellerSku: string | null; name: string }[],
) =>
  withBusiness(testDb.db, adminA, context =>
    recordPlatformListings(
      context,
      shopA,
      lines.map(line => ({ ...line, variation: null })),
    ),
  );

const statusOf = (platformSkuId: string) =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({ status: listing.status })
      .from(listing)
      .where(eq(listing.platformSkuId, platformSkuId)),
  ).then(rows => rows[0].status);

describe('previewCreateItems', () => {
  it('should count the product lines to create, the names with no line, and the combos kept pending', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
      { platformSkuId: 'P-2', sellerSku: null, name: 'ColosBaby Gold 0+ hop' },
      { platformSkuId: 'P-3', sellerSku: null, name: 'Ao so mi' },
      { platformSkuId: 'P-4', sellerSku: null, name: 'Combo ColosBaby Gold' },
    ]);

    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );

    expect(preview).toEqual({
      pending: 4,
      toDraft: 4,
      toLink: 2,
      unmatched: 1,
      comboKept: 1,
      linked: 0,
    });
  });
});

describe('createItemsFromListings', () => {
  it('should create one draft item for a product line, and link each of its platform products to it', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
      { platformSkuId: 'P-2', sellerSku: null, name: 'ColosBaby Gold 0+ hop' },
      { platformSkuId: 'P-3', sellerSku: null, name: 'Ao so mi' },
      { platformSkuId: 'P-4', sellerSku: null, name: 'Combo ColosBaby Gold' },
    ]);

    const result = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(result).toEqual({ created: 4, linked: 2 });
    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ name: product.name, status: sku.status })
        .from(sku)
        .innerJoin(product, eq(product.id, sku.productId)),
    );
    expect(items).toContainEqual({ name: 'ColosBaby Gold', status: 'draft' });

    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          platformSkuId: listing.platformSkuId,
          quantity: listingComponent.quantity,
          skuId: listingComponent.skuId,
        })
        .from(listingComponent)
        .innerJoin(listing, eq(listing.id, listingComponent.listingId))
        .orderBy(asc(listing.platformSkuId)),
    );
    expect(lines.map(line => [line.platformSkuId, line.quantity])).toEqual([
      ['P-1', 1],
      ['P-2', 1],
    ]);
    expect(lines[0].skuId).toBe(lines[1].skuId);
    expect(await statusOf('P-1')).toBe('linked');
    expect(await statusOf('P-3')).toBe('pending');
  });

  it('should link a product line to the item that already has its name, and create nothing', async () => {
    const itemId = await seedItem('ColosBaby Gold', 'CB-01');
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
    ]);

    const result = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(result).toEqual({ created: 3, linked: 1 });
    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listingComponent),
    );
    expect(lines.map(line => line.skuId)).toEqual([itemId]);
    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(items).toHaveLength(4);
  });

  it('should link a combo with a pack number to its product line item, with that quantity', async () => {
    await importLines([
      {
        platformSkuId: 'P-1',
        sellerSku: null,
        name: 'Combo 2 ColosBaby Gold 0+',
      },
      { platformSkuId: 'P-2', sellerSku: null, name: 'Combo ColosBaby Gold' },
    ]);

    const result = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(result).toEqual({ created: 4, linked: 1 });
    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          platformSkuId: listing.platformSkuId,
          quantity: listingComponent.quantity,
        })
        .from(listingComponent)
        .innerJoin(listing, eq(listing.id, listingComponent.listingId)),
    );
    expect(lines).toEqual([{ platformSkuId: 'P-1', quantity: 2 }]);
    expect(await statusOf('P-2')).toBe('pending');
  });

  it('should create nothing when run again', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'Lactoferrin 400g' },
    ]);
    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    const again = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(again).toEqual({ created: 0, linked: 0 });
    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(items).toHaveLength(4);
  });

  it('should create a draft item for each product line flagged to always have one, even with no platform product', async () => {
    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );
    expect(preview.toDraft).toBe(3);

    const result = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(result).toEqual({ created: 3, linked: 0 });
    const names = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ name: product.name })
        .from(product)
        .orderBy(asc(product.name)),
    );
    expect(names.map(row => row.name)).toEqual([
      'ColosBaby Bio Gold',
      'ColosBaby Gold D3K2',
      'ColosBaby IQ Gold',
    ]);
  });

  it('should give a draft the unit of its platform name: a carton is thùng, a can is lon', async () => {
    await importLines([
      {
        platformSkuId: 'P-1',
        sellerSku: null,
        name: 'Thùng 48 Hộp Sữa pha sẵn ColosBaby 110ml',
      },
      { platformSkuId: 'P-2', sellerSku: null, name: 'Lactoferrin 400g lon' },
    ]);

    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    const units = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ name: product.name, unit: sku.unit })
        .from(sku)
        .innerJoin(product, eq(product.id, sku.productId)),
    );
    expect(units).toContainEqual({
      name: 'ColosBaby Gold sữa nước 110ml',
      unit: 'thùng',
    });
    expect(units).toContainEqual({
      name: 'ColosBaby Lactoferrin',
      unit: 'lon',
    });
  });

  it('should count the pending products it would link, even when no item is new', async () => {
    await seedItem('ColosBaby Gold', 'CB-01');
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
      { platformSkuId: 'P-2', sellerSku: null, name: 'Ao so mi' },
    ]);

    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );

    expect(preview.toDraft).toBe(3);
    expect(preview.toLink).toBe(1);
  });

  it('should mark each product it links as linked and take its platform stock as the opening count', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
      { platformSkuId: 'P-2', sellerSku: null, name: 'Combo ColosBaby Gold' },
    ]);
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(listing)
        .set({ raw: { 'warehouse_quantity/Kho HN': '10' } })
        .where(eq(listing.platformSkuId, 'P-1')),
    );

    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(await statusOf('P-1')).toBe('linked');
    expect(await statusOf('P-2')).toBe('pending');
    const counts = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ quantity: stockMovement.quantity })
        .from(stockMovement)
        .where(eq(stockMovement.movementType, 'count')),
    );
    expect(counts.map(row => row.quantity)).toEqual([10]);
  });

  it('should link a product that already has its link from an earlier run and is still pending', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: null, name: 'ColosBaby Gold 0+ lon' },
    ]);
    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );
    // The earlier run left the link in place but the product still pending.
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(listing)
        .set({ status: 'pending' })
        .where(eq(listing.platformSkuId, 'P-1')),
    );

    const result = await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(result.linked).toBe(1);
    expect(await statusOf('P-1')).toBe('linked');
  });
});
