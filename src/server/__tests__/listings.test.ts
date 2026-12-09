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
});
