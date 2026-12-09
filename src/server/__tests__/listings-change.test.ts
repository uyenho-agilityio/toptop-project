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
import { changeListingLink, recordPlatformListings } from '../listings';

// Changing a link (T-65, spec m3-catalog, P-CAT-2). The new lines apply to new orders only:
// the change writes no order and recalculates no old figure.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let shopA = '';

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

const linesOf = (platformSkuId: string) =>
  withBusiness(testDb.db, adminA, async ({ tx }) => {
    const [row] = await tx
      .select({ id: listing.id })
      .from(listing)
      .where(eq(listing.platformSkuId, platformSkuId));
    return tx
      .select({
        skuId: listingComponent.skuId,
        quantity: listingComponent.quantity,
      })
      .from(listingComponent)
      .where(eq(listingComponent.listingId, row.id))
      .orderBy(asc(listingComponent.quantity));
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
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  await testDb.actAsApp();
});

describe('changeListingLink', () => {
  it('should replace the lines of a linked product with the new items, for new orders only', async () => {
    const first = await seedItem('AO-01');
    const second = await seedItem('AO-02');
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-20',
          sellerSku: 'AO-01',
          name: 'Ao',
          variation: null,
        },
      ]),
    );
    expect(await linesOf('PLATFORM-20')).toEqual([
      { skuId: first, quantity: 1 },
    ]);
    const linked = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ id: listing.id })
        .from(listing)
        .where(eq(listing.platformSkuId, 'PLATFORM-20')),
    );

    await changeListingLink(testDb.db, adminA, linked[0].id, [
      { skuId: second, quantity: 2 },
    ]);

    expect(await linesOf('PLATFORM-20')).toEqual([
      { skuId: second, quantity: 2 },
    ]);
  });
});
