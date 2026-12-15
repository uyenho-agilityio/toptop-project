// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { product, shop, sku } from '../database/tables';
import { listPlatformListings, recordPlatformListings } from '../listings';

const PAGE = { page: 1, pageSize: 15 };

// The Platform products list (T-65, Q7): the products of a status, each with its items and
// quantities. A "Linked" product shows the item it is linked to.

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

  await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: 'Ao' })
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
        platformSkuId: 'PLATFORM-40',
        sellerSku: 'AO-01',
        name: 'Ao',
        variation: null,
      },
      {
        platformSkuId: 'PLATFORM-41',
        sellerSku: 'NEW-41',
        name: 'Vay',
        variation: null,
      },
    ]),
  );

  await testDb.actAsApp();
});

describe('listPlatformListings', () => {
  it('should list the linked products with the item and quantity they use', async () => {
    const { rows } = await listPlatformListings(
      testDb.db,
      adminA,
      'linked',
      PAGE,
    );

    expect(rows).toEqual([
      {
        id: expect.any(String),
        platformSkuId: 'PLATFORM-40',
        name: 'Ao',
        variation: null,
        status: 'linked',
        items: [{ code: 'AO-01', quantity: 1 }],
      },
    ]);
  });

  it('should list the pending products, which wait for the Admin to confirm them', async () => {
    const { rows } = await listPlatformListings(
      testDb.db,
      adminA,
      'pending',
      PAGE,
    );

    expect(rows.map(row => [row.platformSkuId, row.status])).toEqual([
      ['PLATFORM-41', 'pending'],
    ]);
  });
});
