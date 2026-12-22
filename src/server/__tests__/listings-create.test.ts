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
} from '../database/tables';
import {
  createItemsFromListings,
  previewCreateItems,
  recordPlatformListings,
} from '../listings';

// The create action (Q-MAP-4, Q-MAP-7): the shop owner creates items for the pending platform
// products once, after import. It only adds: pending products with no item get a draft item or
// a combo link, and linked or confirmed products are never changed.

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

// An active item of Business A with the given code.
const seedItem = (code: string) =>
  withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: code })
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
  it('should count the pending products that will get an item or a link, and the ones that wait', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: 'NEW-01', name: 'Ao so mi' },
      { platformSkuId: 'P-2', sellerSku: 'AO-01_02', name: 'Ao so mi Combo 2' },
      { platformSkuId: 'P-3', sellerSku: 'ZZ-09_03', name: 'Combo 3 Khac' },
    ]);
    // The base item is created after import, so P-2 is not linked at import (Q-MAP-7).
    await seedItem('AO-01');

    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );

    expect(preview).toEqual({
      pending: 3,
      toDraft: 1,
      toLink: 1,
      waitForBase: 1,
      comboKept: 0,
      linked: 0,
    });
  });
});

describe('createItemsFromListings', () => {
  it('should create a draft item for a single product, link a combo to its base item, and leave a combo with no base pending', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: 'NEW-01', name: 'Ao so mi' },
      { platformSkuId: 'P-2', sellerSku: 'AO-01_02', name: 'Ao so mi Combo 2' },
      { platformSkuId: 'P-3', sellerSku: 'ZZ-09_03', name: 'Combo 3 Khac' },
    ]);
    const baseId = await seedItem('AO-01');

    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(await statusOf('P-1')).toBe('pending');
    expect(await statusOf('P-2')).toBe('linked');
    expect(await statusOf('P-3')).toBe('pending');

    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          platformSkuId: listing.platformSkuId,
          skuId: listingComponent.skuId,
          quantity: listingComponent.quantity,
        })
        .from(listingComponent)
        .innerJoin(listing, eq(listing.id, listingComponent.listingId))
        .orderBy(asc(listing.platformSkuId)),
    );
    expect(lines).toEqual([
      expect.objectContaining({ platformSkuId: 'P-1' }),
      { platformSkuId: 'P-2', skuId: baseId, quantity: 2 },
    ]);

    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ status: sku.status }).from(sku).orderBy(asc(sku.code)),
    );
    expect(items.map(row => row.status)).toEqual(['active', 'draft']);
  });

  it('should create nothing when run again, so a second run adds no item', async () => {
    await importLines([
      { platformSkuId: 'P-1', sellerSku: 'NEW-01', name: 'Ao so mi' },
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
    expect(items).toHaveLength(1);
  });

  it('should never make an item of a combo, even with no seller SKU, and keep it pending', async () => {
    await importLines([
      {
        platformSkuId: 'P-7',
        sellerSku: null,
        name: 'Oggi Combo 2 Lon Oggi Cam 900g',
      },
    ]);

    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );
    await withBusiness(testDb.db, adminA, context =>
      createItemsFromListings(context),
    );

    expect(preview.toDraft).toBe(0);
    expect(preview.comboKept).toBe(1);
    expect(await statusOf('P-7')).toBe('pending');
    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(items).toHaveLength(0);
  });

  it('should make a draft item of a single product whose variation has no pack word', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'P-8',
          sellerSku: null,
          name: 'Sua tuoi 1L',
          variation: 'Hop',
        },
      ]),
    );

    const preview = await withBusiness(testDb.db, adminA, context =>
      previewCreateItems(context),
    );

    expect(preview.toDraft).toBe(1);
    expect(preview.comboKept).toBe(0);
  });
});
