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
} from '../database/tables';
import { recordPlatformListings } from '../listings';

// Platform products from imported orders (T-65, spec m3-catalog, Q-MAP-3, Q-MAP-4,
// P-CAT-1). A platform product that matches no item becomes a "pending" listing with a
// draft item; one that matches exactly one item becomes a "linked" listing.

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

  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;

  await testDb.actAsApp();
});

describe('recordPlatformListings', () => {
  it('should create a pending listing with a draft item for a platform product that matches no item', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-1',
          sellerSku: 'NEW-01',
          name: 'Ao so mi',
          variation: 'Do',
        },
      ]),
    );

    const listings = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listing),
    );
    expect(listings.map(row => [row.platformSkuId, row.status])).toEqual([
      ['PLATFORM-1', 'pending'],
    ]);

    const drafts = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku).where(eq(sku.status, 'draft')),
    );
    expect(drafts).toHaveLength(1);
  });

  it('should link a platform product to the one item whose code matches its seller SKU', async () => {
    const itemId = await withBusiness(
      testDb.db,
      adminA,
      async ({ tx, businessId }) => {
        const [created] = await tx
          .insert(product)
          .values({ businessId, name: 'Ao so mi' })
          .returning({ id: product.id });
        const [item] = await tx
          .insert(sku)
          .values({
            businessId,
            productId: created.id,
            code: 'AO-01',
            unit: 'cai',
            status: 'active',
          })
          .returning({ id: sku.id });
        return item.id;
      },
    );

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-2',
          sellerSku: 'AO-01',
          name: 'Ao so mi',
          variation: 'Do',
        },
      ]),
    );

    const linked = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          status: listing.status,
          skuId: listingComponent.skuId,
          quantity: listingComponent.quantity,
        })
        .from(listing)
        .innerJoin(
          listingComponent,
          eq(listingComponent.listingId, listing.id),
        ),
    );
    expect(linked).toEqual([{ status: 'linked', skuId: itemId, quantity: 1 }]);
  });

  it('should record a platform product once when the same file is imported again', async () => {
    const line = {
      platformSkuId: 'PLATFORM-3',
      sellerSku: 'NEW-03',
      name: 'Quan jean',
      variation: null,
    };
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [line]),
    );

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [line]),
    );

    const listings = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listing).where(eq(listing.platformSkuId, 'PLATFORM-3')),
    );
    expect(listings).toHaveLength(1);
  });

  it('should leave both platform products pending when two of them share a seller SKU', async () => {
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: 'Vay' })
        .returning({ id: product.id });
      await tx.insert(sku).values({
        businessId,
        productId: created.id,
        code: 'DUP-01',
        unit: 'cai',
        status: 'active',
      });
    });

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-4',
          sellerSku: 'DUP-01',
          name: 'Vay',
          variation: null,
        },
        {
          platformSkuId: 'PLATFORM-5',
          sellerSku: 'DUP-01',
          name: 'Vay',
          variation: null,
        },
      ]),
    );

    const statuses = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          platformSkuId: listing.platformSkuId,
          status: listing.status,
        })
        .from(listing),
    );
    expect(statuses).toEqual([
      { platformSkuId: 'PLATFORM-4', status: 'pending' },
      { platformSkuId: 'PLATFORM-5', status: 'pending' },
    ]);
  });

  it('should create no draft item for a combo product, only a pending listing with no lines', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-6',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: null,
        },
      ]),
    );

    const listings = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ status: listing.status })
        .from(listing)
        .where(eq(listing.platformSkuId, 'PLATFORM-6')),
    );
    expect(listings).toEqual([{ status: 'pending' }]);

    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(items).toHaveLength(0);

    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listingComponent),
    );
    expect(lines).toHaveLength(0);
  });

  it('should keep the draft item for a product whose name and SKU suffix do not agree on a combo', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-7',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 3',
          variation: null,
        },
      ]),
    );

    const drafts = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku).where(eq(sku.status, 'draft')),
    );
    expect(drafts).toHaveLength(1);
  });

  it('should link a combo product to its base item times N when that item exists, creating no item', async () => {
    const itemId = await withBusiness(
      testDb.db,
      adminA,
      async ({ tx, businessId }) => {
        const [created] = await tx
          .insert(product)
          .values({ businessId, name: 'Ao so mi' })
          .returning({ id: product.id });
        const [item] = await tx
          .insert(sku)
          .values({
            businessId,
            productId: created.id,
            code: 'AO-01',
            unit: 'cai',
            status: 'active',
          })
          .returning({ id: sku.id });
        return item.id;
      },
    );

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-8',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: null,
        },
      ]),
    );

    const linked = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          status: listing.status,
          skuId: listingComponent.skuId,
          quantity: listingComponent.quantity,
        })
        .from(listing)
        .innerJoin(listingComponent, eq(listingComponent.listingId, listing.id))
        .where(eq(listing.platformSkuId, 'PLATFORM-8')),
    );
    expect(linked).toEqual([{ status: 'linked', skuId: itemId, quantity: 2 }]);

    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(items).toHaveLength(1);
  });

  it('should not link a combo to an item of another business that has the same code', async () => {
    await withBusiness(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      async ({ tx, businessId }) => {
        const [created] = await tx
          .insert(product)
          .values({ businessId, name: 'Ao so mi B' })
          .returning({ id: product.id });
        await tx.insert(sku).values({
          businessId,
          productId: created.id,
          code: 'AO-01',
          unit: 'cai',
          status: 'active',
        });
      },
    );

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-9',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: null,
        },
      ]),
    );

    const listings = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ status: listing.status })
        .from(listing)
        .where(eq(listing.platformSkuId, 'PLATFORM-9')),
    );
    expect(listings).toEqual([{ status: 'pending' }]);

    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listingComponent),
    );
    expect(lines).toHaveLength(0);
  });

  it('should leave a combo pending when its seller SKU appears on two platform products', async () => {
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: 'Ao so mi' })
        .returning({ id: product.id });
      await tx.insert(sku).values({
        businessId,
        productId: created.id,
        code: 'AO-01',
        unit: 'cai',
        status: 'active',
      });
    });

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-12',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: 'Do',
        },
        {
          platformSkuId: 'PLATFORM-13',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: 'Xanh',
        },
      ]),
    );

    const statuses = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          platformSkuId: listing.platformSkuId,
          status: listing.status,
        })
        .from(listing),
    );
    expect(statuses).toEqual([
      { platformSkuId: 'PLATFORM-12', status: 'pending' },
      { platformSkuId: 'PLATFORM-13', status: 'pending' },
    ]);

    const lines = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(listingComponent),
    );
    expect(lines).toHaveLength(0);
  });
});

describe('recordPlatformListings: saved seller codes', () => {
  it('should leave a combo pending when a saved listing holds the same seller SKU with stray spaces', async () => {
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: 'Ao so mi' })
        .returning({ id: product.id });
      await tx.insert(sku).values({
        businessId,
        productId: created.id,
        code: 'AO-01',
        unit: 'cai',
        status: 'active',
      });
      await tx.insert(listing).values({
        businessId,
        shopId: shopA,
        platformSkuId: 'PLATFORM-14',
        sellerSku: ' AO-01_02 ',
        name: 'Ao so mi Combo 2',
        status: 'pending',
      });
    });

    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-15',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: null,
        },
      ]),
    );

    const status = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ status: listing.status })
        .from(listing)
        .where(eq(listing.platformSkuId, 'PLATFORM-15')),
    );
    expect(status).toEqual([{ status: 'pending' }]);
  });
});
