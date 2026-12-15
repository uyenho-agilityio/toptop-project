// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { listPlatformListings } from '../listings';
import {
  listing,
  listingComponent,
  product,
  shop,
  sku,
} from '../database/tables';

const PAGE = { page: 1, pageSize: 15 };

// Row-level security and composite foreign keys on the platform link tables (T-65, spec
// m3-catalog, Q-FND-2). A Business sees and writes only its own listings, and a link
// line can point only at an inventory item of its own Business.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

let shopA = '';
let shopB = '';
let skuB = '';
let listingB = '';

const listingOf = (
  businessId: string,
  shopId: string,
  platformSkuId: string,
) => ({
  businessId,
  shopId,
  platformSkuId,
  name: 'Ao so mi',
  status: 'pending',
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
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);

  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  shopB = shops.find(s => s.businessId === 'biz-b')!.id;

  await testDb.db
    .insert(listing)
    .values(listingOf('biz-a', shopA, 'PLATFORM-A-1'));
  const [b] = await testDb.db
    .insert(listing)
    .values(listingOf('biz-b', shopB, 'PLATFORM-B-1'))
    .returning({ id: listing.id });
  listingB = b.id;

  const [productB] = await testDb.db
    .insert(product)
    .values({ businessId: 'biz-b', name: 'Ao so mi' })
    .returning({ id: product.id });
  const [skuRow] = await testDb.db
    .insert(sku)
    .values({
      businessId: 'biz-b',
      productId: productB.id,
      code: 'AO-B-01',
      unit: 'unit',
      status: 'draft',
    })
    .returning({ id: sku.id });
  skuB = skuRow.id;

  await testDb.actAsApp();
});

describe('listing row-level security', () => {
  it('should return only the own Business listings, with no filter', async () => {
    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(listing),
    );

    expect(rows.map(row => row.businessId)).toEqual(['biz-b']);
  });

  it('should not list another Business platform products in the list service', async () => {
    const { rows: seenByA } = await listPlatformListings(
      testDb.db,
      adminA,
      'pending',
      PAGE,
    );
    const { rows: seenByB } = await listPlatformListings(
      testDb.db,
      adminB,
      'pending',
      PAGE,
    );

    expect(seenByA.map(row => row.id)).not.toContain(listingB);
    expect(seenByB.map(row => row.id)).toEqual([listingB]);
  });

  it('should reject a listing written into another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminB, ({ tx }) =>
        tx.insert(listing).values(listingOf('biz-a', shopA, 'PLATFORM-A-2')),
      ),
    ).rejects.toThrow();
  });
});

describe('listing_component row-level security', () => {
  it('should reject a link line that names an inventory item of another Business', async () => {
    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.insert(listingComponent).values({
          businessId: 'biz-a',
          listingId: listingB,
          skuId: skuB,
          quantity: 1,
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('sku draft removal', () => {
  it('should delete a draft item of its own Business that nothing refers to', async () => {
    await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.delete(sku).where(eq(sku.id, skuB)),
    );

    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(rows).toEqual([]);
  });

  it('should keep a draft item that a platform product still refers to', async () => {
    await withBusiness(testDb.db, adminB, ({ tx, businessId }) =>
      tx.insert(listingComponent).values({
        businessId,
        listingId: listingB,
        skuId: skuB,
        quantity: 1,
      }),
    );

    await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.delete(sku).where(eq(sku.id, skuB)),
    );

    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(rows.map(row => row.id)).toEqual([skuB]);
  });

  it('should keep a product that an item still refers to', async () => {
    const [target] = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select({ productId: sku.productId }).from(sku).where(eq(sku.id, skuB)),
    );

    await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.delete(product).where(eq(product.id, target.productId)),
    );

    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select({ id: product.id }).from(product),
    );
    expect(rows.map(row => row.id)).toContain(target.productId);
  });

  it('should keep an active item when a delete is attempted', async () => {
    await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.update(sku).set({ status: 'active' }).where(eq(sku.id, skuB)),
    );

    // Row-level security hides the row from the delete, so nothing is removed.
    await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.delete(sku).where(eq(sku.id, skuB)),
    );

    const rows = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(sku),
    );
    expect(rows.map(row => row.id)).toEqual([skuB]);
  });
});
