// @vitest-environment node
import { and, eq } from 'drizzle-orm';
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
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
  stockLocation,
  stockMovement,
  stockSerial,
  stockSerialHistory,
} from '../database/tables';
import { applyOrderStock } from '../order-stock';
import {
  assignSerials,
  listWaitingSerialLines,
  assignSerialsFor,
  lookupSerial,
  lookupSerialFor,
  SerialError,
  unassignedUnitsOf,
} from '../serials';

// Serial units on orders (T-136, spec m3-inventory Q-TRK-5). An order deducts stock at once
// and its serials are "Not assigned" until the packing step links them. Assigning changes the
// unit's status and link only, never the stock ledger. Every test runs as the app role.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';
const SKU_OTHER = '00000000-0000-4000-8000-0000000000b3';
const LOCATION_A = '00000000-0000-4000-8000-0000000000d1';
const RECEIPT_A = '00000000-0000-4000-8000-0000000000f1';
const SALES_ORDER_A = '00000000-0000-4000-8000-0000000000c1';
const ORDER_LINE_A = '00000000-0000-4000-8000-0000000000c2';
const ORDER_LINE_B = '00000000-0000-4000-8000-0000000000c4';
const LISTING_A = '00000000-0000-4000-8000-0000000000c3';

const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

// Two units of SKU_A received (serials 001 to 003 in stock), and an order line of two units
// of SKU_A deducted by a sale line. Seeded as the owner, before the app role runs.
const tiktokShop = () =>
  asSuperuser(async () => {
    const [row] = await testDb.db
      .select({ id: shop.id })
      .from(shop)
      .where(
        and(eq(shop.businessId, 'biz-a'), eq(shop.platformCode, 'tiktok_shop')),
      );
    return row.id;
  });

const seedSale = () =>
  asSuperuser(async () => {
    const [tiktok] = await testDb.db
      .select({ id: shop.id })
      .from(shop)
      .where(eq(shop.businessId, 'biz-a'));
    await testDb.db.insert(stockLocation).values({
      id: LOCATION_A,
      businessId: 'biz-a',
      name: 'Kho',
      isDefault: true,
    });
    await testDb.db.insert(stockMovement).values({
      id: RECEIPT_A,
      businessId: 'biz-a',
      skuId: SKU_A,
      locationId: LOCATION_A,
      movementType: 'receipt',
      quantity: 3,
      effectiveDate: '2026-12-10',
      createdBy: 'user-a',
    });
    await testDb.db.insert(stockSerial).values(
      ['860000000001', '860000000002', '860000000003'].map(serial => ({
        businessId: 'biz-a',
        skuId: SKU_A,
        serial,
        receivedMovementId: RECEIPT_A,
        receivedOn: '2026-12-10',
      })),
    );
    await testDb.db.insert(salesOrder).values({
      outcome: 'valid',
      id: SALES_ORDER_A,
      businessId: 'biz-a',
      shopId: tiktok.id,
      platformOrderId: 'ORD-1001',
      orderTime: new Date('2026-12-14T10:00:00+07:00'),
      status: 'completed',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      id: ORDER_LINE_A,
      businessId: 'biz-a',
      salesOrderId: SALES_ORDER_A,
      lineNo: 1,
      sku: 'PLAT-1',
      quantity: 2,
      unitPrice: 4000000,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(listing).values({
      id: LISTING_A,
      businessId: 'biz-a',
      shopId: tiktok.id,
      platformSkuId: 'PLAT-1',
      name: 'Dien thoai A',
      status: 'linked',
    });
    await testDb.db.insert(listingComponent).values({
      businessId: 'biz-a',
      listingId: LISTING_A,
      skuId: SKU_A,
      quantity: 1,
    });
  });

const unitStatus = (serial: string) =>
  asSuperuser(async () => {
    const [unit] = await testDb.db
      .select({
        status: stockSerial.status,
        orderLineId: stockSerial.orderLineId,
      })
      .from(stockSerial)
      .where(eq(stockSerial.serial, serial));
    return unit;
  });

const ledgerStock = () =>
  asSuperuser(async () => {
    const rows = await testDb.db
      .select({ quantity: stockMovement.quantity })
      .from(stockMovement)
      .where(eq(stockMovement.skuId, SKU_A));
    return rows.reduce((sum, row) => sum + row.quantity, 0);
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
    truncate stock_serial, stock_movement, stock_location, order_line, sales_order, sku, product, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(product).values({
    id: PRODUCT_A,
    businessId: 'biz-a',
    name: 'Dien thoai A',
    trackingMode: 'serial',
  });
  await testDb.db.insert(sku).values([
    {
      id: SKU_A,
      businessId: 'biz-a',
      productId: PRODUCT_A,
      code: 'PHONE-A',
      unit: 'cai',
      status: 'active',
    },
    {
      id: SKU_OTHER,
      businessId: 'biz-a',
      productId: PRODUCT_A,
      code: 'PHONE-C',
      unit: 'cai',
      status: 'active',
    },
  ]);
  await testDb.actAsApp();
  await seedSale();
});

describe('unassignedUnitsOf', () => {
  it('should count the units of an order line that have no serial yet', async () => {
    const count = await withBusiness(testDb.db, adminA, ctx =>
      unassignedUnitsOf(ctx, ORDER_LINE_A, SKU_A),
    );

    expect(count).toBe(2);
  });

  it('should not deduct stock while the order has no serial assigned', async () => {
    expect(await ledgerStock()).toBe(3);
  });
});

describe('assignSerials', () => {
  it('should link the serials to the order line and mark them sold', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    expect(await unitStatus('860000000001')).toEqual({
      status: 'sold',
      orderLineId: ORDER_LINE_A,
    });
    const count = await withBusiness(testDb.db, adminA, ctx =>
      unassignedUnitsOf(ctx, ORDER_LINE_A, SKU_A),
    );
    expect(count).toBe(1);
  });

  it('should deduct one unit of stock per serial assigned', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    expect(await ledgerStock()).toBe(2);
  });

  it('should refuse more serials than the order line has unassigned units', async () => {
    const attempt = withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001', '860000000002', '860000000003'],
      }),
    );

    await expect(attempt).rejects.toBeInstanceOf(SerialError);
    await expect(attempt).rejects.toThrow('serials_exceed_unassigned');
    expect(await unitStatus('860000000001')).toEqual({
      status: 'in_stock',
      orderLineId: null,
    });
  });

  it('should refuse a serial that is not in stock', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    const attempt = withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    await expect(attempt).rejects.toThrow('serial_not_in_stock');
  });

  it('should refuse a serial that belongs to another item', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(stockSerial)
        .set({ skuId: SKU_OTHER })
        .where(eq(stockSerial.serial, '860000000002'));
    });

    const attempt = withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000002'],
      }),
    );

    await expect(attempt).rejects.toThrow('serial_not_in_stock');
  });

  it('should link a serial that came back to stock as sellable', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(stockSerial)
        .set({ status: 'returned_sellable' })
        .where(eq(stockSerial.serial, '860000000002'));
    });

    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000002'],
      }),
    );

    expect(await unitStatus('860000000002')).toEqual({
      status: 'sold',
      orderLineId: ORDER_LINE_A,
    });
  });

  it('should keep the earlier order of a returned serial in its history when it is assigned again', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(stockSerial)
        .set({
          status: 'returned_sellable',
          orderLineId: ORDER_LINE_A,
        })
        .where(eq(stockSerial.serial, '860000000002'));
      await testDb.db.insert(orderLine).values({
        id: ORDER_LINE_B,
        businessId: 'biz-a',
        salesOrderId: SALES_ORDER_A,
        lineNo: 2,
        sku: 'PLAT-1',
        quantity: 1,
        unitPrice: 4000000,
        sourceCode: 'manual_entry',
      });
    });

    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_B,
        skuId: SKU_A,
        serials: ['860000000002'],
      }),
    );

    const history = await asSuperuser(() =>
      testDb.db
        .select({
          fromOrderLineId: stockSerialHistory.fromOrderLineId,
          toOrderLineId: stockSerialHistory.toOrderLineId,
        })
        .from(stockSerialHistory),
    );
    expect(history).toEqual([
      { fromOrderLineId: ORDER_LINE_A, toOrderLineId: ORDER_LINE_B },
    ]);
  });

  it('should not write history for a serial taken straight from stock', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    const history = await asSuperuser(() =>
      testDb.db.select().from(stockSerialHistory),
    );
    expect(history).toEqual([]);
  });

  it('should refuse a serial that came back damaged', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(stockSerial)
        .set({ status: 'returned_damaged' })
        .where(eq(stockSerial.serial, '860000000002'));
    });

    const attempt = withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000002'],
      }),
    );

    await expect(attempt).rejects.toThrow('serial_not_in_stock');
  });
});

describe('lookupSerial', () => {
  it('should show where a sold serial came from and which order sold it', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    const found = await withBusiness(testDb.db, adminA, ctx =>
      lookupSerial(ctx, '860000000001'),
    );

    expect(found).toMatchObject({
      serial: '860000000001',
      status: 'sold',
      productName: 'Dien thoai A',
      receivedOn: '2026-12-10',
      orderNumber: 'ORD-1001',
      orderLineId: ORDER_LINE_A,
    });
  });

  it('should show a unit still in stock without an order', async () => {
    const found = await withBusiness(testDb.db, adminA, ctx =>
      lookupSerial(ctx, '860000000003'),
    );

    expect(found).toMatchObject({
      status: 'in_stock',
      orderNumber: null,
      orderLineId: null,
    });
  });

  it('should return null for a serial the Business does not hold', async () => {
    const found = await withBusiness(testDb.db, adminA, ctx =>
      lookupSerial(ctx, '999999999999'),
    );

    expect(found).toBeNull();
  });
});

describe('scoped entry points', () => {
  it('should not find another Business serial through the lookup', async () => {
    const found = await lookupSerialFor(testDb.db, adminB, '860000000001');

    expect(found).toBeNull();
  });

  it('should refuse to assign serials to an order line of another Business', async () => {
    const attempt = assignSerialsFor(testDb.db, adminB, ORDER_LINE_A, {
      skuId: SKU_A,
      serials: ['860000000001'],
    });

    await expect(attempt).rejects.toThrow('serials_exceed_unassigned');
    expect(await unitStatus('860000000001')).toEqual({
      status: 'in_stock',
      orderLineId: null,
    });
  });

  it('should keep the serial history of one Business out of another', async () => {
    const serialId = await asSuperuser(async () => {
      const [unit] = await testDb.db
        .select({ id: stockSerial.id })
        .from(stockSerial)
        .where(eq(stockSerial.serial, '860000000001'));
      await testDb.db.insert(stockSerialHistory).values({
        businessId: 'biz-a',
        stockSerialId: unit.id,
        fromOrderLineId: ORDER_LINE_A,
        toOrderLineId: ORDER_LINE_A,
      });
      return unit.id;
    });

    const seenByB = await withBusiness(testDb.db, adminB, ctx =>
      ctx.tx.select().from(stockSerialHistory),
    );
    expect(seenByB).toEqual([]);

    const writeIntoA = withBusiness(testDb.db, adminB, ctx =>
      ctx.tx.insert(stockSerialHistory).values({
        businessId: 'biz-a',
        stockSerialId: serialId,
        fromOrderLineId: ORDER_LINE_A,
        toOrderLineId: ORDER_LINE_A,
      }),
    );
    const failure = await writeIntoA.then(
      () => null,
      (error: { cause?: { message?: string } }) => error.cause?.message,
    );
    expect(failure).toMatch(/row-level security/);
  });

  it('should assign serials through the Business scope', async () => {
    await assignSerialsFor(testDb.db, adminA, ORDER_LINE_A, {
      skuId: SKU_A,
      serials: ['860000000001'],
    });

    const found = await lookupSerialFor(testDb.db, adminA, '860000000001');
    expect(found).toMatchObject({ status: 'sold', orderNumber: 'ORD-1001' });
  });
});

describe('order stock for serial items', () => {
  it('should not deduct an order until its serials are assigned, then deduct on assignment', async () => {
    const shopId = await tiktokShop();
    const before = await ledgerStock();
    await withBusiness(testDb.db, adminA, ctx =>
      applyOrderStock(ctx, shopId, [
        {
          salesOrderId: SALES_ORDER_A,
          orderTime: new Date('2026-12-14T10:00:00+07:00'),
          previousStatus: null,
          status: 'to_ship',
          lines: [
            {
              orderLineId: ORDER_LINE_A,
              platformSkuId: 'PLAT-1',
              quantity: 2,
              returnedQuantity: 0,
            },
          ],
        },
      ]),
    );
    expect(await ledgerStock()).toBe(before);

    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );
    expect(await ledgerStock()).toBe(before - 1);
  });

  it('should release an assigned unit back to stock when its order is cancelled before shipment', async () => {
    const shopId = await tiktokShop();
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );
    const before = await ledgerStock();

    await withBusiness(testDb.db, adminA, ctx =>
      applyOrderStock(ctx, shopId, [
        {
          salesOrderId: SALES_ORDER_A,
          orderTime: new Date('2026-12-14T10:00:00+07:00'),
          previousStatus: 'to_ship',
          status: 'cancelled',
          lines: [
            {
              orderLineId: ORDER_LINE_A,
              platformSkuId: 'PLAT-1',
              quantity: 2,
              returnedQuantity: 0,
            },
          ],
        },
      ]),
    );

    expect(await ledgerStock()).toBe(before + 1);
    expect(await unitStatus('860000000001')).toEqual({
      status: 'in_stock',
      orderLineId: null,
    });
  });
});

describe('listWaitingSerialLines', () => {
  it('should list the order line still missing its serials, with the units not assigned', async () => {
    const lines = await withBusiness(testDb.db, adminA, ctx =>
      listWaitingSerialLines(ctx),
    );

    expect(lines).toEqual([
      expect.objectContaining({
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        orderNumber: 'ORD-1001',
        unassigned: 2,
      }),
    ]);
  });

  it('should count down as serials are assigned', async () => {
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001'],
      }),
    );

    const lines = await withBusiness(testDb.db, adminA, ctx =>
      listWaitingSerialLines(ctx),
    );

    expect(lines[0].unassigned).toBe(1);
  });

  it('should keep a returned order in the waiting list, since it was shipped with its serials', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(salesOrder)
        .set({ status: 'returned' })
        .where(eq(salesOrder.id, SALES_ORDER_A));
    });

    const lines = await withBusiness(testDb.db, adminA, ctx =>
      listWaitingSerialLines(ctx),
    );

    expect(lines).toEqual([expect.objectContaining({ unassigned: 2 })]);
  });

  it('should leave out an order created before the serial tracking start', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(salesOrder)
        .set({ createdAt: new Date('2026-12-01T00:00:00+07:00') })
        .where(eq(salesOrder.id, SALES_ORDER_A));
    });

    const lines = await withBusiness(testDb.db, adminA, ctx =>
      listWaitingSerialLines(ctx),
    );

    expect(lines).toEqual([]);
  });

  it('should leave out the order once it is cancelled', async () => {
    await asSuperuser(async () => {
      await testDb.db
        .update(salesOrder)
        .set({ status: 'cancelled' })
        .where(eq(salesOrder.id, SALES_ORDER_A));
    });

    const lines = await withBusiness(testDb.db, adminA, ctx =>
      listWaitingSerialLines(ctx),
    );

    expect(lines).toEqual([]);
  });
});
