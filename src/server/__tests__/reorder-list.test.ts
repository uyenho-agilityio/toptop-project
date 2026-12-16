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
  member,
  memberPermission,
  user,
  orderLine,
  product,
  purchaseRecord,
  purchaseRecordLine,
  salesOrder,
  shop,
  sku,
  skuSupplier,
  stockMovement,
  supplier,
} from '../database/tables';
import { defaultLocationId } from '../stock-movements';
import { listReorderItems } from '../reorder-list';
import { InventoryItemError } from '../inventory-items';

// The Products-to-reorder list (T-71, spec m3-inventory "Items to reorder", Q-ROP-2,
// Q-STK-7, Q-ROP-4). Expected figures are worked out by hand: 90 units sold in the 30-day
// window is 3 a day; × 5 days lead time = 15; + 4 safety stock = 19 (the reorder point).

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const DAY_MS = 24 * 60 * 60 * 1000;

let shopA = '';
let supplierA = '';

type Seeded = { skuId: string; platformSku: string };

// One active item with its platform product linked, a lead time and a safety stock of 4.
const seedItem = (
  code: string,
  values: Partial<typeof sku.$inferInsert> = {},
  businessId = 'biz-a',
): Promise<Seeded> =>
  withBusiness(
    testDb.db,
    { businessId, userId: `user-${businessId.slice(-1)}` },
    async ctx => {
      const [created] = await ctx.tx
        .insert(product)
        .values({ businessId, name: `Product ${code}` })
        .returning({ id: product.id });
      const [item] = await ctx.tx
        .insert(sku)
        .values({
          businessId,
          productId: created.id,
          code,
          unit: 'cai',
          status: 'active',
          leadTimeDays: 5,
          safetyStock: 4,
          ...values,
        })
        .returning({ id: sku.id });
      const platformSku = `PLATFORM-${code}`;
      const shopId =
        businessId === 'biz-a'
          ? shopA
          : (
              await ctx.tx
                .select({ id: shop.id })
                .from(shop)
                .where(eq(shop.businessId, businessId))
            )[0].id;
      const [link] = await ctx.tx
        .insert(listing)
        .values({
          businessId,
          shopId,
          platformSkuId: platformSku,
          name: code,
          status: 'linked',
        })
        .returning({ id: listing.id });
      await ctx.tx.insert(listingComponent).values({
        businessId,
        listingId: link.id,
        skuId: item.id,
        quantity: 1,
      });
      return { skuId: item.id, platformSku };
    },
  );

// Sales in the window: one order with one line for the platform product.
const addSales = (item: Seeded, quantity: number, status = 'completed') =>
  withBusiness(testDb.db, adminA, async ctx => {
    const [order] = await ctx.tx
      .insert(salesOrder)
      .values({
        outcome: 'valid',
        businessId: 'biz-a',
        shopId: shopA,
        platformOrderId: `ORDER-${item.platformSku}-${status}-${quantity}`,
        orderTime: new Date(Date.now() - DAY_MS),
        status,
        sourceCode: 'import_file',
      })
      .returning({ id: salesOrder.id });
    await ctx.tx.insert(orderLine).values({
      businessId: 'biz-a',
      salesOrderId: order.id,
      lineNo: 1,
      sku: item.platformSku,
      quantity,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    });
  });

// The opening stock of an item: a count line (it marks the item as counted).
const setStock = (skuId: string, quantity: number) =>
  withBusiness(testDb.db, adminA, async ctx => {
    const locationId = await defaultLocationId(ctx);
    await ctx.tx.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId,
      locationId,
      movementType: 'count',
      quantity,
      effectiveDate: new Date().toISOString().slice(0, 10),
      createdBy: 'user-a',
    });
  });

// One purchase record with one stock-unit line for the item.
const addPurchase = (
  skuId: string,
  quantity: number,
  status: 'waiting' | 'cancelled',
) =>
  withBusiness(testDb.db, adminA, async ctx => {
    const [record] = await ctx.tx
      .insert(purchaseRecord)
      .values({
        businessId: 'biz-a',
        number: `PO-${skuId.slice(0, 8)}-${status}-${quantity}`,
        supplierId: supplierA,
        status,
        orderDate: '2026-12-01',
        total: 0,
      })
      .returning({ id: purchaseRecord.id });
    await ctx.tx.insert(purchaseRecordLine).values({
      businessId: 'biz-a',
      recordId: record.id,
      lineNo: 1,
      skuId,
      unitKind: 'stock',
      quantity,
      stockQuantity: quantity,
      unitPrice: 0,
      lineTotal: 0,
    });
  });

const listed = async () =>
  listReorderItems(testDb.db, adminA, { now: new Date() });

const rowOf = async (skuId: string) =>
  (await listed()).rows.find(row => row.skuId === skuId);

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate listing_component, listing, sku, product, import_batch, sales_order, order_line, settlement_line, ad_spend, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user", supplier, purchase_record, purchase_record_line, sku_supplier, stock_movement, stock_location, stock_lot cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(s => s.businessId === 'biz-a')!.id;
  const [created] = await testDb.db
    .insert(supplier)
    .values({ businessId: 'biz-a', name: 'Supplier A', leadTimeDays: 4 })
    .returning({ id: supplier.id });
  supplierA = created.id;
  // A User with no Inventory grant: the list must refuse them.
  await testDb.db.insert(user).values({
    id: 'user-d',
    name: 'User D',
    email: 'user-d@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-d',
    organizationId: 'biz-a',
    userId: 'user-d',
    role: 'user',
  });
  await testDb.actAsApp();
});

describe('listReorderItems: who is listed', () => {
  it('should list an item at its reorder point, with quantity on order and the reminder', async () => {
    // Reorder point 19; stock 9; a waiting record of 4 on order: suggested 19 - 9 - 4 = 6.
    const item = await seedItem('AO-01');
    await addSales(item, 90);
    await setStock(item.skuId, 9);
    await addPurchase(item.skuId, 4, 'waiting');
    await addPurchase(item.skuId, 50, 'cancelled');

    const row = await rowOf(item.skuId);

    expect(row).toMatchObject({
      reorderPoint: 19,
      stock: 9,
      onOrder: 4,
      suggestedQuantity: 6,
      leadTimeDays: 5,
      isOutOfStock: false,
      reminder: 'orderToday',
    });
  });

  it('should not list an item above its reorder point', async () => {
    const item = await seedItem('AO-02');
    await addSales(item, 90);
    await setStock(item.skuId, 20);

    expect(await rowOf(item.skuId)).toBeUndefined();
  });

  it('should list an out-of-stock item with the order-now reminder, even without sales', async () => {
    const item = await seedItem('AO-03');
    await setStock(item.skuId, 0);

    expect(await rowOf(item.skuId)).toMatchObject({
      stock: 0,
      isOutOfStock: true,
      reminder: 'orderNow',
    });
  });

  it('should leave out an item whose opening stock was never entered', async () => {
    const item = await seedItem('AO-04');
    await addSales(item, 90);

    expect(await rowOf(item.skuId)).toBeUndefined();
    expect((await listed()).uncheckedCount).toBe(0);
  });

  it('should leave out an inactive item', async () => {
    const item = await seedItem('AO-05', { status: 'inactive' });
    await setStock(item.skuId, 0);

    expect(await rowOf(item.skuId)).toBeUndefined();
  });

  it('should use the manual reorder level in place of the calculated point', async () => {
    const item = await seedItem('AO-06', { manualReorderLevel: 30 });
    await addSales(item, 90);
    await setStock(item.skuId, 25);

    expect(await rowOf(item.skuId)).toMatchObject({ reorderPoint: 30 });
  });
});

describe('listReorderItems: lead time and missing inputs', () => {
  it('should use the main supplier lead time when the item has none of its own', async () => {
    const item = await seedItem('AO-07', { leadTimeDays: null });
    await withBusiness(testDb.db, adminA, async ctx => {
      await ctx.tx.insert(skuSupplier).values({
        businessId: 'biz-a',
        skuId: item.skuId,
        supplierId: supplierA,
        isMain: true,
      });
    });
    await setStock(item.skuId, 0);

    expect(await rowOf(item.skuId)).toMatchObject({
      leadTimeDays: 4,
      supplierId: supplierA,
      supplierName: 'Supplier A',
      reminder: 'orderNow',
    });
  });

  it('should count an item that cannot be checked for lack of lead time, and not list it', async () => {
    const item = await seedItem('AO-08', { leadTimeDays: null });
    await addSales(item, 90);
    await setStock(item.skuId, 5);

    const page = await listed();

    expect(page.rows.find(row => row.skuId === item.skuId)).toBeUndefined();
    expect(page.uncheckedCount).toBe(1);
  });

  it('should still list an out-of-stock item that has no lead time, with the lead-time reminder', async () => {
    const item = await seedItem('AO-09', { leadTimeDays: null });
    await setStock(item.skuId, 0);

    expect(await rowOf(item.skuId)).toMatchObject({
      isOutOfStock: true,
      reminder: 'leadTimeMissing',
    });
  });
});

describe('listReorderItems: the row and the Business', () => {
  it('should send no money figure in a row', async () => {
    const item = await seedItem('AO-10');
    await setStock(item.skuId, 0);

    const row = await rowOf(item.skuId);

    expect(Object.keys(row ?? {}).sort()).toEqual(
      [
        'code',
        'isOutOfStock',
        'leadTimeDays',
        'name',
        'onOrder',
        'reminder',
        'reorderPoint',
        'skuId',
        'stock',
        'suggestedQuantity',
        'supplierId',
        'supplierName',
        'unit',
        'variant',
      ].sort(),
    );
  });

  it('should never list an item of another Business', async () => {
    const mine = await seedItem('AO-11');
    await setStock(mine.skuId, 0);
    const theirs = await seedItem('BO-01', {}, 'biz-b');
    await withBusiness(testDb.db, adminB, async ctx => {
      const locationId = await defaultLocationId(ctx);
      await ctx.tx.insert(stockMovement).values({
        businessId: 'biz-b',
        skuId: theirs.skuId,
        locationId,
        movementType: 'count',
        quantity: 0,
        effectiveDate: new Date().toISOString().slice(0, 10),
        createdBy: 'user-b',
      });
    });

    const page = await listed();

    expect(page.rows.map(row => row.skuId)).toEqual([mine.skuId]);
  });
});

describe('listReorderItems: access and negative stock', () => {
  it('should refuse a User who has no Inventory permission', async () => {
    await seedItem('AO-12');

    await expect(
      listReorderItems(testDb.db, { businessId: 'biz-a', userId: 'user-d' }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });

  it('should show a sold-beyond-stock item as 0 and list it as out of stock', async () => {
    const item = await seedItem('AO-13');
    await setStock(item.skuId, 0);
    await withBusiness(testDb.db, adminA, async ctx => {
      await ctx.tx.insert(stockMovement).values({
        businessId: 'biz-a',
        skuId: item.skuId,
        locationId: await defaultLocationId(ctx),
        movementType: 'sale',
        quantity: -5,
        effectiveDate: new Date().toISOString().slice(0, 10),
        createdBy: 'user-a',
      });
    });

    expect(await rowOf(item.skuId)).toMatchObject({
      stock: 0,
      isOutOfStock: true,
    });
  });
});

describe('listReorderItems: supplier names', () => {
  const inventoryOnly = { businessId: 'biz-a', userId: 'user-e' };

  beforeEach(async () => {
    await testDb.client.exec('reset role');
    await testDb.db.insert(user).values({
      id: 'user-e',
      name: 'User E',
      email: 'user-e@example.com',
    });
    await testDb.db.insert(member).values({
      id: 'member-e',
      organizationId: 'biz-a',
      userId: 'user-e',
      role: 'user',
    });
    await testDb.db.insert(memberPermission).values({
      businessId: 'biz-a',
      memberId: 'member-e',
      moduleCode: 'inventory',
      levelCode: 'view',
    });
    await testDb.actAsApp();
  });

  it('should hide the supplier name from a User who has Inventory but not Suppliers', async () => {
    const item = await seedItem('AO-14');
    await withBusiness(testDb.db, adminA, async ctx => {
      await ctx.tx.insert(skuSupplier).values({
        businessId: 'biz-a',
        skuId: item.skuId,
        supplierId: supplierA,
        isMain: true,
      });
    });
    await setStock(item.skuId, 0);

    const page = await listReorderItems(testDb.db, inventoryOnly);

    expect(page.canSeeSuppliers).toBe(false);
    expect(page.rows[0]).toMatchObject({
      supplierId: null,
      supplierName: null,
    });
  });

  it('should show the supplier name to the Admin', async () => {
    const item = await seedItem('AO-15');
    await withBusiness(testDb.db, adminA, async ctx => {
      await ctx.tx.insert(skuSupplier).values({
        businessId: 'biz-a',
        skuId: item.skuId,
        supplierId: supplierA,
        isMain: true,
      });
    });
    await setStock(item.skuId, 0);

    const page = await listReorderItems(testDb.db, adminA);

    expect(page.canSeeSuppliers).toBe(true);
    expect(page.rows[0]).toMatchObject({ supplierName: 'Supplier A' });
  });
});
