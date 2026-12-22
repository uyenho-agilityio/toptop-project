// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { listing, product, shop, sku } from '../database/tables';
import {
  changeListingLink,
  listActiveItemOptions,
  listPlatformListings,
  recordPlatformListings,
} from '../listings';
import { postManualMovement } from '../stock-movements';
import { shownStockOf } from '../inventory-items';

const PAGE = { page: 1, pageSize: 15 };

// The Platform products list (T-65, Q7): the products of a status, each with its items and
// quantities. A "Linked" product shows the item it is linked to.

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
        referenceStock: null,
        appStock: null,
        suggestedCombo: null,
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

  describe('reference stock, app stock and combo suggestion (T-156)', () => {
    const listingIdOf = (platformSkuId: string) =>
      withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
        const [row] = await tx
          .select({ id: listing.id })
          .from(listing)
          .where(
            and(
              eq(listing.businessId, businessId),
              eq(listing.platformSkuId, platformSkuId),
            ),
          );
        return row.id;
      });

    const skuIdOf = (code: string) =>
      withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
        const [row] = await tx
          .select({ id: sku.id })
          .from(sku)
          .where(and(eq(sku.businessId, businessId), eq(sku.code, code)));
        return row.id;
      });

    const setRaw = (platformSkuId: string, raw: Record<string, string>) =>
      withBusiness(testDb.db, adminA, ({ tx, businessId }) =>
        tx
          .update(listing)
          .set({ raw })
          .where(
            and(
              eq(listing.businessId, businessId),
              eq(listing.platformSkuId, platformSkuId),
            ),
          ),
      );

    it('should show the warehouse total as the reference figure, never the listing price', async () => {
      await setRaw('PLATFORM-40', {
        price: '4500000',
        'warehouse_quantity/1': '7',
        'warehouse_quantity/2': '3',
      });
      await postManualMovement(testDb.db, adminA, {
        skuId: await skuIdOf('AO-01'),
        movementType: 'count',
        quantity: 4,
        effectiveDate: '2026-12-01',
      });

      const { rows } = await listPlatformListings(
        testDb.db,
        adminA,
        'linked',
        PAGE,
      );

      expect(rows[0]).toMatchObject({ referenceStock: 10, appStock: 4 });
    });

    it('should show no figure for a product with no warehouse cell and no counted stock', async () => {
      const { rows } = await listPlatformListings(
        testDb.db,
        adminA,
        'pending',
        PAGE,
      );

      expect(rows[0]).toMatchObject({ referenceStock: null, appStock: null });
    });

    it('should suggest a combo when the name says Combo N and the SKU ends _0N, with one matching item', async () => {
      await withBusiness(testDb.db, adminA, context =>
        recordPlatformListings(context, shopA, [
          {
            platformSkuId: 'PLATFORM-42',
            sellerSku: 'AO-01_02',
            name: 'Combo 2 Ao',
            variation: null,
          },
          // A second product with the same seller SKU keeps the combo pending (P-CAT-1, Q-MAP-7).
          {
            platformSkuId: 'PLATFORM-43',
            sellerSku: 'AO-01_02',
            name: 'Combo 2 Ao',
            variation: 'Xanh',
          },
        ]),
      );

      const { rows } = await listPlatformListings(
        testDb.db,
        adminA,
        'pending',
        PAGE,
      );

      expect(
        rows.find(row => row.platformSkuId === 'PLATFORM-42'),
      ).toMatchObject({ suggestedCombo: { code: 'AO-01', quantity: 2 } });
      expect(
        rows.find(row => row.platformSkuId === 'PLATFORM-41'),
      ).toMatchObject({ suggestedCombo: null });
    });

    it('should give a combo the number of combos its base item can make', async () => {
      await postManualMovement(testDb.db, adminA, {
        skuId: await skuIdOf('AO-01'),
        movementType: 'count',
        quantity: 5,
        effectiveDate: '2026-12-01',
      });
      await changeListingLink(
        testDb.db,
        adminA,
        await listingIdOf('PLATFORM-40'),
        [{ skuId: await skuIdOf('AO-01'), quantity: 2 }],
      );

      const { rows } = await listPlatformListings(
        testDb.db,
        adminA,
        'linked',
        PAGE,
      );

      expect(rows[0]).toMatchObject({
        items: [{ code: 'AO-01', quantity: 2 }],
        appStock: 2,
      });
    });
  });

  describe('combo suggestion with no usable base item (T-156)', () => {
    it('should suggest nothing when the base code matches no item or only an inactive one', async () => {
      await withBusiness(testDb.db, adminA, async context => {
        await context.tx
          .insert(product)
          .values({ businessId: context.businessId, name: 'Bo' })
          .returning({ id: product.id })
          .then(async ([created]) => {
            await context.tx.insert(sku).values({
              businessId: context.businessId,
              productId: created.id,
              code: 'BO-01',
              unit: 'cai',
              status: 'inactive',
            });
          });
        await recordPlatformListings(context, shopA, [
          {
            platformSkuId: 'PLATFORM-50',
            sellerSku: 'BO-01_02',
            name: 'Combo 2 Bo',
            variation: null,
          },
          {
            platformSkuId: 'PLATFORM-51',
            sellerSku: 'NOPE_02',
            name: 'Combo 2 Nope',
            variation: null,
          },
        ]);
      });

      const { rows } = await listPlatformListings(
        testDb.db,
        adminA,
        'pending',
        PAGE,
      );

      expect(
        rows.find(row => row.platformSkuId === 'PLATFORM-50'),
      ).toMatchObject({ suggestedCombo: null });
      expect(
        rows.find(row => row.platformSkuId === 'PLATFORM-51'),
      ).toMatchObject({ suggestedCombo: null });
    });
  });

  describe('shown stock is Business-scoped (T-156)', () => {
    it('should not read another Business stock when asked for its item', async () => {
      const otherSku = await withBusiness(
        testDb.db,
        adminB,
        async ({ tx, businessId }) => {
          const [created] = await tx
            .insert(product)
            .values({ businessId, name: 'Bo' })
            .returning({ id: product.id });
          const [row] = await tx
            .insert(sku)
            .values({
              businessId,
              productId: created.id,
              code: 'B-01',
              unit: 'cai',
              status: 'active',
            })
            .returning({ id: sku.id });
          return row.id;
        },
      );
      await postManualMovement(testDb.db, adminB, {
        skuId: otherSku,
        movementType: 'count',
        quantity: 9,
        effectiveDate: '2026-12-01',
      });

      const shown = await withBusiness(testDb.db, adminA, context =>
        shownStockOf(context, [otherSku]),
      );

      expect(shown.has(otherSku)).toBe(false);
    });
  });
});

describe('listActiveItemOptions', () => {
  it('should offer every active item, not only the first page of the inventory', async () => {
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: 'Combo base' })
        .returning({ id: product.id });
      await tx.insert(sku).values(
        Array.from({ length: 20 }, (_, index) => ({
          businessId,
          productId: created.id,
          code: `BASE-${String(index).padStart(2, '0')}`,
          unit: 'cai',
          status: 'active' as const,
        })),
      );
      await tx.insert(sku).values({
        businessId,
        productId: created.id,
        code: 'OLD-01',
        unit: 'cai',
        status: 'inactive',
      });
    });

    const options = await listActiveItemOptions(testDb.db, adminA);

    expect(options).toHaveLength(21);
    expect(options.map(option => option.code)).toContain('BASE-19');
    expect(options.map(option => option.code)).not.toContain('OLD-01');
  });

  it('should offer a draft item too, since the create action makes drafts that a link can use', async () => {
    await withBusiness(testDb.db, adminA, async ({ tx, businessId }) => {
      const [created] = await tx
        .insert(product)
        .values({ businessId, name: 'ColosBaby Bio Gold' })
        .returning({ id: product.id });
      await tx.insert(sku).values({
        businessId,
        productId: created.id,
        code: 'DRAFT-01',
        unit: '-',
        status: 'draft',
      });
    });

    const options = await listActiveItemOptions(testDb.db, adminA);

    expect(options.map(option => option.code)).toContain('DRAFT-01');
  });
});
