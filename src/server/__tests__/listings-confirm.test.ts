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
import { confirmListings, recordPlatformListings } from '../listings';
import { member, user } from '../database/tables';

// Confirming pending platform products (T-65, spec m3-catalog, Q-MAP-2, Q-MAP-4, Q6).
// "Single item" keeps the draft item with the Admin's unit; "Combo" and "Link to an
// existing item" replace the draft item with the chosen item lines.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

let shopA = '';

// An active inventory item of Business A, with the given code.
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

// The id of the platform product with this platform SKU ID, in Business A.
const idOf = (platformSkuId: string) =>
  withBusiness(testDb.db, adminA, async ({ tx }) => {
    const [row] = await tx
      .select({ id: listing.id })
      .from(listing)
      .where(eq(listing.platformSkuId, platformSkuId));
    return row;
  });

// Records one platform product with no item of its code: it becomes pending.
const recordPending = (platformSkuId: string) =>
  withBusiness(testDb.db, adminA, context =>
    recordPlatformListings(context, shopA, [
      {
        platformSkuId,
        sellerSku: null,
        name: `Product ${platformSkuId}`,
        variation: null,
      },
    ]),
  );

const listingStatus = (platformSkuId: string) =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({ id: listing.id, status: listing.status })
      .from(listing)
      .where(eq(listing.platformSkuId, platformSkuId)),
  ).then(rows => rows[0]);

const linesOf = (listingId: string) =>
  withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .select({
        skuId: listingComponent.skuId,
        quantity: listingComponent.quantity,
      })
      .from(listingComponent)
      .where(eq(listingComponent.listingId, listingId))
      .orderBy(asc(listingComponent.quantity)),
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
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  await testDb.actAsApp();
});

describe('confirmListings: single item', () => {
  it('should link the pending product to its draft item, with the unit the Admin enters', async () => {
    await recordPending('PLATFORM-10');
    const pending = await listingStatus('PLATFORM-10');

    await confirmListings(testDb.db, adminA, {
      action: 'single',
      listingIds: [pending.id],
      components: [],
      unit: 'cai',
    });

    expect((await listingStatus('PLATFORM-10')).status).toBe('linked');
    const items = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ status: sku.status, unit: sku.unit }).from(sku),
    );
    expect(items).toEqual([{ status: 'active', unit: 'cai' }]);
  });
});

describe('confirmListings: bulk single items', () => {
  it('should refuse a bulk single confirmation that includes a combo, and change no row', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-17',
          sellerSku: 'AO-17_02',
          name: 'Ao Combo 2',
          variation: null,
        },
      ]),
    );
    await recordPending('PLATFORM-18');
    const [combo, single] = [
      await listingStatus('PLATFORM-17'),
      await listingStatus('PLATFORM-18'),
    ];

    await expect(
      confirmListings(testDb.db, adminA, {
        action: 'single',
        listingIds: [combo.id, single.id],
        components: [],
        unit: 'cai',
      }),
    ).rejects.toThrow('A combo is confirmed one by one');

    expect((await listingStatus('PLATFORM-17')).status).toBe('pending');
    expect((await listingStatus('PLATFORM-18')).status).toBe('pending');
  });

  it('should refuse a bulk single confirmation that includes a combo with no draft item, and change no row', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-21',
          sellerSku: 'AO-02_02',
          name: 'Ao Combo 2',
          variation: null,
        },
      ]),
    );
    await recordPending('PLATFORM-22');
    const [combo, single] = [
      await listingStatus('PLATFORM-21'),
      await listingStatus('PLATFORM-22'),
    ];

    await expect(
      confirmListings(testDb.db, adminA, {
        action: 'single',
        listingIds: [combo.id, single.id],
        components: [],
        unit: 'cai',
      }),
    ).rejects.toThrow('A combo is confirmed one by one');

    expect((await listingStatus('PLATFORM-21')).status).toBe('pending');
    expect((await listingStatus('PLATFORM-22')).status).toBe('pending');
  });

  it('should link a combo with no draft item to its chosen item lines, creating no item for it', async () => {
    await withBusiness(testDb.db, adminA, context =>
      recordPlatformListings(context, shopA, [
        {
          platformSkuId: 'PLATFORM-23',
          sellerSku: 'AO-02_02',
          name: 'Ao Combo 2',
          variation: null,
        },
      ]),
    );
    // Seeded after the combo is recorded, so no base item exists yet and the combo stays pending (Q-MAP-7).
    const base = await seedItem('AO-02');
    const pending = await listingStatus('PLATFORM-23');

    await confirmListings(testDb.db, adminA, {
      action: 'combo',
      listingIds: [pending.id],
      components: [{ skuId: base, quantity: 2 }],
    });

    expect((await listingStatus('PLATFORM-23')).status).toBe('linked');
    expect(await linesOf(pending.id)).toEqual([{ skuId: base, quantity: 2 }]);
    const codes = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ code: sku.code }).from(sku),
    );
    expect(codes.map(row => row.code)).toEqual(['AO-02']);
  });

  it('should confirm several single items together in one request', async () => {
    await recordPending('PLATFORM-19');
    await recordPending('PLATFORM-20');
    const [first, second] = [
      await listingStatus('PLATFORM-19'),
      await listingStatus('PLATFORM-20'),
    ];

    await confirmListings(testDb.db, adminA, {
      action: 'single',
      listingIds: [first.id, second.id],
      components: [],
      unit: 'cai',
    });

    expect((await listingStatus('PLATFORM-19')).status).toBe('linked');
    expect((await listingStatus('PLATFORM-20')).status).toBe('linked');
  });
});

describe('confirmListings: combo and link', () => {
  it('should replace the draft item with the chosen item lines and remove the draft item', async () => {
    const first = await seedItem('ITEM-A');
    const second = await seedItem('ITEM-B');
    await recordPending('PLATFORM-11');
    const pending = await listingStatus('PLATFORM-11');

    await confirmListings(testDb.db, adminA, {
      action: 'combo',
      listingIds: [pending.id],
      components: [
        { skuId: first, quantity: 2 },
        { skuId: second, quantity: 1 },
      ],
    });

    expect((await listingStatus('PLATFORM-11')).status).toBe('linked');
    expect(await linesOf(pending.id)).toEqual([
      { skuId: second, quantity: 1 },
      { skuId: first, quantity: 2 },
    ]);
    const codes = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ code: sku.code }).from(sku),
    );
    expect(codes.map(row => row.code).sort()).toEqual(['ITEM-A', 'ITEM-B']);
  });

  it('should confirm a pending product from the backfill, which has no draft item yet', async () => {
    const [backfilled] = await withBusiness(
      testDb.db,
      adminA,
      ({ tx, businessId }) =>
        tx
          .insert(listing)
          .values({
            businessId,
            shopId: shopA,
            platformSkuId: 'PLATFORM-BF',
            sellerSku: null,
            name: 'Backfilled product',
            variation: null,
            status: 'pending',
          })
          .returning({ id: listing.id }),
    );

    await confirmListings(testDb.db, adminA, {
      action: 'single',
      listingIds: [backfilled.id],
      components: [],
      unit: 'hop',
    });

    expect((await listingStatus('PLATFORM-BF')).status).toBe('linked');
    const lines = await linesOf(backfilled.id);
    expect(lines).toHaveLength(1);
    const [created] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ unit: sku.unit, status: sku.status })
        .from(sku)
        .where(eq(sku.id, lines[0].skuId)),
    );
    expect(created).toEqual({ unit: 'hop', status: 'active' });
  });

  it('should remove the product row of the draft item when a combo replaces it', async () => {
    const item = await seedItem('ITEM-D');
    await recordPending('PLATFORM-13');
    const pending = await listingStatus('PLATFORM-13');

    await confirmListings(testDb.db, adminA, {
      action: 'combo',
      listingIds: [pending.id],
      components: [{ skuId: item, quantity: 1 }],
    });

    const products = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ name: product.name })
        .from(product)
        .where(eq(product.name, 'Product PLATFORM-13')),
    );
    expect(products).toEqual([]);
  });

  it('should link the pending product to one existing item in the quantity given', async () => {
    const item = await seedItem('ITEM-C');
    await recordPending('PLATFORM-12');
    const pending = await listingStatus('PLATFORM-12');

    await confirmListings(testDb.db, adminA, {
      action: 'link',
      listingIds: [pending.id],
      components: [{ skuId: item, quantity: 3 }],
    });

    expect(await linesOf(pending.id)).toEqual([{ skuId: item, quantity: 3 }]);
    const codes = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select({ code: sku.code }).from(sku),
    );
    expect(codes.map(row => row.code)).toEqual(['ITEM-C']);
  });

  it('should refuse a combo over several pending products at once', async () => {
    const item = await seedItem('ITEM-D');
    await recordPending('PLATFORM-13');
    await recordPending('PLATFORM-14');
    const [first, second] = await Promise.all([
      listingStatus('PLATFORM-13'),
      listingStatus('PLATFORM-14'),
    ]);

    await expect(
      confirmListings(testDb.db, adminA, {
        action: 'combo',
        listingIds: [first.id, second.id],
        components: [{ skuId: item, quantity: 1 }],
      }),
    ).rejects.toThrow();
  });

  it('should not confirm a pending product of another Business', async () => {
    await recordPending('PLATFORM-15');
    const pending = await listingStatus('PLATFORM-15');

    await expect(
      confirmListings(testDb.db, adminB, {
        action: 'single',
        listingIds: [pending.id],
        components: [],
        unit: 'cai',
      }),
    ).rejects.toThrow();
  });

  it('should refuse a confirmation by a User of the Business', async () => {
    await recordPending('PLATFORM-16');
    const pending = await listingStatus('PLATFORM-16');
    await testDb.client.exec('reset role;');
    await testDb.db
      .insert(user)
      .values({ id: 'user-u', name: 'Minh', email: 'minh@example.com' });
    await testDb.db.insert(member).values({
      id: 'member-u',
      organizationId: 'biz-a',
      userId: 'user-u',
      role: 'user',
    });
    await testDb.actAsApp();

    await expect(
      confirmListings(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-u' },
        {
          action: 'single',
          listingIds: [pending.id],
          components: [],
          unit: 'cai',
        },
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect((await listingStatus('PLATFORM-16')).status).toBe('pending');
  });

  it('should take the platform stock of a confirmed link as the opening count of an item that has none, once', async () => {
    await recordPending('PLATFORM-OPEN-1');
    const first = await idOf('PLATFORM-OPEN-1');
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(listing)
        .set({
          raw: {
            'warehouse_quantity/Kho HN': '10',
            'warehouse_quantity/Kho HCM': '5',
          },
        })
        .where(eq(listing.id, first.id)),
    );
    await confirmListings(testDb.db, adminA, {
      action: 'single',
      listingIds: [first.id],
      components: [],
      unit: 'cai',
    });

    const counts = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({
          quantity: stockMovement.quantity,
          skuId: stockMovement.skuId,
        })
        .from(stockMovement)
        .where(eq(stockMovement.movementType, 'count')),
    );
    expect(counts).toHaveLength(1);
    expect(counts[0].quantity).toBe(15);

    await recordPending('PLATFORM-OPEN-2');
    const second = await idOf('PLATFORM-OPEN-2');
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(listing)
        .set({ raw: { 'warehouse_quantity/Kho HN': '7' } })
        .where(eq(listing.id, second.id)),
    );
    await confirmListings(testDb.db, adminA, {
      action: 'link',
      listingIds: [second.id],
      components: [{ skuId: counts[0].skuId, quantity: 1 }],
    });

    const afterSecond = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ quantity: stockMovement.quantity })
        .from(stockMovement)
        .where(eq(stockMovement.movementType, 'count')),
    );
    expect(afterSecond).toHaveLength(1);
  });

  it('should confirm a link with no stock figure in its platform row and post no count', async () => {
    await recordPending('PLATFORM-OPEN-3');
    const pending = await idOf('PLATFORM-OPEN-3');

    await confirmListings(testDb.db, adminA, {
      action: 'single',
      listingIds: [pending.id],
      components: [],
      unit: 'cai',
    });

    const counts = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select()
        .from(stockMovement)
        .where(eq(stockMovement.movementType, 'count')),
    );
    expect(counts).toHaveLength(0);
    expect((await listingStatus('PLATFORM-OPEN-3')).status).toBe('linked');
  });
});
