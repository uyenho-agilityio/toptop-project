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
  orderLine,
  product,
  salesOrder,
  shop,
  sku,
  stockLocation,
  stockMovement,
  stockReturn,
  stockSerial,
} from '../database/tables';
import { resolveReturn } from '../stock-returns';
import { assignSerials } from '../serials';

// A returned serial unit (T-136, spec m3-inventory Q-STK-5, Q-TRK-5). The Admin's choice takes
// the exact serials. A unit sold on the order goes back to stock (Sellable) or is kept as
// Damaged; a unit still in stock may be taken on a return when the order has no serial yet.
// Every test runs as the app role.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';
const LOCATION_A = '00000000-0000-4000-8000-0000000000d1';
const RECEIPT_A = '00000000-0000-4000-8000-0000000000f1';
const SALES_ORDER_A = '00000000-0000-4000-8000-0000000000c1';
const ORDER_LINE_A = '00000000-0000-4000-8000-0000000000c2';
const LISTING_A = '00000000-0000-4000-8000-0000000000c3';
const RETURN_A = '00000000-0000-4000-8000-0000000000e1';

const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

// Three units received; two of them sold on the order line; no serial linked yet.
const seedOrderAndReturn = (quantity: number) =>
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
      platformOrderId: 'ORD-2001',
      orderTime: new Date('2026-12-14T10:00:00+07:00'),
      status: 'completed',
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(orderLine).values({
      id: ORDER_LINE_A,
      businessId: 'biz-a',
      salesOrderId: SALES_ORDER_A,
      lineNo: 1,
      sku: 'PLAT-2',
      quantity: 2,
      unitPrice: 4000000,
      sourceCode: 'manual_entry',
    });
    await testDb.db.insert(listing).values({
      id: LISTING_A,
      businessId: 'biz-a',
      shopId: tiktok.id,
      platformSkuId: 'PLAT-2',
      name: 'Dien thoai A',
      status: 'linked',
    });
    await testDb.db.insert(listingComponent).values({
      businessId: 'biz-a',
      listingId: LISTING_A,
      skuId: SKU_A,
      quantity: 1,
    });
    await testDb.db.insert(stockReturn).values({
      id: RETURN_A,
      businessId: 'biz-a',
      orderLineId: ORDER_LINE_A,
      skuId: SKU_A,
      quantity,
      state: 'awaiting',
    });
  });

const unitOf = (serial: string) =>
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
      .select({
        quantity: stockMovement.quantity,
        type: stockMovement.movementType,
      })
      .from(stockMovement)
      .where(eq(stockMovement.skuId, SKU_A));
    return rows;
  });

const sum = (rows: { quantity: number }[]) =>
  rows.reduce((total, row) => total + row.quantity, 0);

const settleReturn = (raw: unknown) =>
  resolveReturn(testDb.db, adminA, RETURN_A, raw);

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_return, stock_serial, stock_movement, stock_location, order_line, sales_order, sku, product, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_A, businessId: 'biz-a', name: 'Dien thoai A' });
  await testDb.db.insert(sku).values({
    id: SKU_A,
    businessId: 'biz-a',
    productId: PRODUCT_A,
    code: 'PHONE-A',
    unit: 'cai',
    status: 'active',
  });
  await testDb.db
    .update(product)
    .set({ trackingMode: 'serial' })
    .where(eq(product.id, PRODUCT_A));
  await testDb.actAsApp();
});

describe('resolveReturn with serial units', () => {
  it('should return the exact sold unit to stock as Sellable and link it', async () => {
    await seedOrderAndReturn(1);
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001', '860000000002'],
      }),
    );

    await settleReturn({ choice: 'sellable', serials: ['860000000001'] });

    expect(await unitOf('860000000001')).toEqual({
      status: 'returned_sellable',
      orderLineId: ORDER_LINE_A,
    });
    const lines = await ledgerStock();
    expect(lines.some(line => line.type === 'return_restock')).toBe(true);
    expect(sum(lines)).toBe(2);
  });

  it('should link a unit still in stock when the order has units left to assign', async () => {
    await seedOrderAndReturn(1);

    await settleReturn({
      choice: 'sellable',
      serials: ['860000000003'],
    });

    expect(await unitOf('860000000003')).toEqual({
      status: 'returned_sellable',
      orderLineId: ORDER_LINE_A,
    });
    const lines = await ledgerStock();
    expect(lines.some(line => line.type === 'return_restock')).toBe(true);
  });

  it('should refuse a unit still in stock when the order has no units left to assign', async () => {
    await seedOrderAndReturn(1);
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001', '860000000002'],
      }),
    );

    const attempt = settleReturn({
      choice: 'sellable',
      serials: ['860000000003'],
    });

    await expect(attempt).rejects.toThrow('serial_not_on_order');
    expect(await unitOf('860000000003')).toEqual({
      status: 'in_stock',
      orderLineId: null,
    });
  });

  it('should keep a damaged unit out of stock and post no restock line', async () => {
    await seedOrderAndReturn(1);
    await withBusiness(testDb.db, adminA, ctx =>
      assignSerials(ctx, {
        orderLineId: ORDER_LINE_A,
        skuId: SKU_A,
        serials: ['860000000001', '860000000002'],
      }),
    );

    await settleReturn({
      choice: 'damaged',
      reasonCode: 'expired',
      serials: ['860000000001'],
    });

    expect(await unitOf('860000000001')).toEqual({
      status: 'returned_damaged',
      orderLineId: ORDER_LINE_A,
    });
    const lines = await ledgerStock();
    expect(lines.some(line => line.type === 'return_restock')).toBe(false);
  });

  it('should refuse a return whose serial count differs from the quantity', async () => {
    await seedOrderAndReturn(2);

    const attempt = settleReturn({
      choice: 'sellable',
      serials: ['860000000001'],
    });

    await expect(attempt).rejects.toThrow('serial_count_mismatch');
  });

  it('should refuse a serial sent to a non-serial item', async () => {
    await seedOrderAndReturn(1);
    await testDb.client.exec('reset role');
    await testDb.db
      .update(product)
      .set({ trackingMode: 'quantity' })
      .where(eq(product.id, PRODUCT_A));
    await testDb.actAsApp();

    const attempt = settleReturn({
      choice: 'sellable',
      serials: ['860000000001'],
    });

    await expect(attempt).rejects.toThrow('serials_not_expected');
  });
});
