// @vitest-environment node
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
import { InventoryItemError, updateInventoryItem } from '../inventory-items';

// Deactivating an item that sits in a platform link (T-65, spec m3-catalog, Q9). The
// Admin is warned first; the save goes through only when the Admin confirms.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let shopA = '';
let linkedItem = '';
let freeItem = '';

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
  linkedItem = await seedItem('AO-01');
  freeItem = await seedItem('AO-02');

  await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [link] = await tx
      .insert(listing)
      .values({
        businessId,
        shopId: shopA,
        platformSkuId: 'PLATFORM-30',
        name: 'Ao',
        status: 'linked',
      })
      .returning({ id: listing.id });
    await tx.insert(listingComponent).values({
      businessId,
      listingId: link.id,
      skuId: linkedItem,
      quantity: 1,
    });
  });

  await testDb.actAsApp();
});

describe('updateInventoryItem: deactivating a linked item', () => {
  it('should refuse to deactivate an item in a platform link until the Admin confirms', async () => {
    const error = await updateInventoryItem(testDb.db, adminA, linkedItem, {
      status: 'inactive',
    }).catch(caught => caught);

    expect(error).toBeInstanceOf(InventoryItemError);
    expect(error.reason).toBe('item-in-link');
  });

  it('should deactivate the linked item once the Admin confirms the warning', async () => {
    const view = await updateInventoryItem(
      testDb.db,
      adminA,
      linkedItem,
      { status: 'inactive' },
      { confirmLinkedDeactivation: true },
    );

    expect(view.status).toBe('inactive');
  });

  it('should deactivate an item that no link uses without a warning', async () => {
    const view = await updateInventoryItem(testDb.db, adminA, freeItem, {
      status: 'inactive',
    });

    expect(view.status).toBe('inactive');
  });
});
