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
import { exportItemRows, exportPlatformRows } from '../listings-export';

// The export of current items and platform products (spec m3-catalog, Q-TPL-3). Each row is
// in the template's layout; a platform product has one row per item link. Only the Business
// of the caller is exported.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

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

// An item of the given Business, with its code, status and selling price.
const seedItem = (
  scope: typeof adminA,
  code: string,
  status: string,
  salePrice: number | null,
) =>
  withBusiness(testDb.db, scope, async ({ tx, businessId }) => {
    const [created] = await tx
      .insert(product)
      .values({ businessId, name: `Product ${code}` })
      .returning({ id: product.id });
    const [item] = await tx
      .insert(sku)
      .values({
        businessId,
        productId: created.id,
        code,
        unit: 'cai',
        status,
        salePrice,
      })
      .returning({ id: sku.id });
    return item.id;
  });

describe('exportItemRows', () => {
  it('should list every item of the Business with its code, unit, price and status', async () => {
    await seedItem(adminA, 'AO-01', 'active', 150000);
    await seedItem(adminA, 'AO-02', 'inactive', null);

    const rows = await withBusiness(testDb.db, adminA, context =>
      exportItemRows(context),
    );

    expect(rows).toEqual([
      {
        name: 'Product AO-01',
        unit: 'cai',
        category: '',
        code: 'AO-01',
        sellingPrice: '150000',
        status: 'active',
      },
      {
        name: 'Product AO-02',
        unit: 'cai',
        category: '',
        code: 'AO-02',
        sellingPrice: '',
        status: 'inactive',
      },
    ]);
  });

  it('should not list an item of another Business', async () => {
    await seedItem(adminA, 'AO-01', 'active', 150000);
    await seedItem(adminB, 'BO-01', 'active', 90000);

    const rows = await withBusiness(testDb.db, adminA, context =>
      exportItemRows(context),
    );

    expect(rows.map(row => row.code)).toEqual(['AO-01']);
  });
});

describe('exportPlatformRows', () => {
  it('should list a pending product with an empty item, and a combo with one row per item link', async () => {
    const baseId = await seedItem(adminA, 'AO-01', 'active', 150000);
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [pending] = await tx
        .insert(listing)
        .values({
          businessId,
          shopId: shopA,
          platformSkuId: 'P-1',
          sellerSku: 'NEW-01',
          name: 'Ao so mi',
          variation: 'Do',
          status: 'pending',
        })
        .returning({ id: listing.id });
      expect(pending.id).toBeTruthy();
      const [combo] = await tx
        .insert(listing)
        .values({
          businessId,
          shopId: shopA,
          platformSkuId: 'P-2',
          sellerSku: 'AO-01_02',
          name: 'Ao so mi Combo 2',
          variation: null,
          status: 'linked',
        })
        .returning({ id: listing.id });
      await tx.insert(listingComponent).values({
        businessId,
        listingId: combo.id,
        skuId: baseId,
        quantity: 2,
      });
    });

    const rows = await withBusiness(testDb.db, adminA, context =>
      exportPlatformRows(context),
    );

    expect(rows).toEqual([
      {
        platformSkuId: 'P-1',
        sellerSku: 'NEW-01',
        name: 'Ao so mi',
        variation: 'Do',
        listingStatus: 'pending',
        itemCode: '',
        quantity: '',
      },
      {
        platformSkuId: 'P-2',
        sellerSku: 'AO-01_02',
        name: 'Ao so mi Combo 2',
        variation: '',
        listingStatus: 'linked',
        itemCode: 'AO-01',
        quantity: '2',
      },
    ]);
  });
});
