// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createPurchaseRecordInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  product,
  purchaseRecordLine,
  stockLocation,
  sku,
  skuPurchaseUnit,
  stockMovement,
  stockSerial,
  supplier,
} from '../database/tables';
import { createPurchaseRecord, PurchaseRecordError } from '../purchase-records';
import { receiveRecord } from '../purchase-receive';

// Receiving serial units (T-136, spec m3-inventory Q-TRK-5). Every test runs as the app role,
// so row-level security is in force. A serial item is received with one serial per unit: the
// count must equal the quantity, no serial may repeat, and a serial may not be held already
// in the same Business. A refused receipt writes nothing.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const PRODUCT_A = '50000000-0000-4000-8000-000000000001';
const SKU_B = '40000000-0000-4000-8000-00000000000b';
const PRODUCT_B = '50000000-0000-4000-8000-000000000002';

const phoneInput = () =>
  createPurchaseRecordInputSchema.parse({
    supplierId: SUPPLIER_A,
    orderDate: '2026-12-15',
    dueDate: null,
    depositAmount: 0,
    lines: [
      { skuId: SKU_A, quantity: 2, unitKind: 'stock', unitPrice: 4000000 },
    ],
  });

const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

const setSerialMode = () =>
  asSuperuser(async () => {
    await testDb.db
      .update(product)
      .set({ trackingMode: 'serial' })
      .where(eq(product.id, PRODUCT_A));
  });

const lineIdOf = (recordId: string) =>
  asSuperuser(async () => {
    const [row] = await testDb.db
      .select({ id: purchaseRecordLine.id })
      .from(purchaseRecordLine)
      .where(eq(purchaseRecordLine.recordId, recordId));
    return row.id;
  });

const serialsInBusiness = (businessId: string) =>
  asSuperuser(async () => {
    const rows = await testDb.db
      .select({
        serial: stockSerial.serial,
        status: stockSerial.status,
        movementId: stockSerial.receivedMovementId,
      })
      .from(stockSerial)
      .where(eq(stockSerial.businessId, businessId));
    return rows;
  });

const ledgerLines = () =>
  asSuperuser(async () =>
    testDb.db
      .select({ id: stockMovement.id, quantity: stockMovement.quantity })
      .from(stockMovement)
      .where(eq(stockMovement.skuId, SKU_A)),
  );

const receiveWith = (recordId: string, lineId: string, serials: string[]) =>
  receiveRecord(testDb.db, adminA, recordId, {
    lines: [
      {
        lineId,
        receivedQuantity: 2,
        lotCode: null,
        expiryDate: null,
        serials,
      },
    ],
  });

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_serial, purchase_payment, purchase_record, purchase_record_line, sku_supplier,
      sku_purchase_unit, sku, product, supplier, data_change_log, stock_movement,
      stock_location, stock_lot, member_permission, member, invitation, shop,
      organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(supplier)
    .values([{ id: SUPPLIER_A, businessId: 'biz-a', name: 'Dai ly Phu An' }]);
  await testDb.db.insert(product).values([
    { id: PRODUCT_A, businessId: 'biz-a', name: 'Dien thoai A' },
    { id: PRODUCT_B, businessId: 'biz-b', name: 'Dien thoai B' },
  ]);
  await testDb.db.insert(sku).values({
    id: SKU_A,
    businessId: 'biz-a',
    productId: PRODUCT_A,
    code: 'PHONE-A',
    unit: 'cai',
    status: 'active',
  });
  await testDb.db.insert(skuPurchaseUnit).values({
    businessId: 'biz-a',
    skuId: SKU_A,
    name: 'cai',
    factor: 1,
  });
  await testDb.actAsApp();
  await setSerialMode();
});

describe('receiveRecord with serial units', () => {
  it('should add one unit per serial and link each to the receipt line', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    const lineId = await lineIdOf(record.id);

    await receiveWith(record.id, lineId, ['860000000001', '860000000002']);

    const units = await serialsInBusiness('biz-a');
    expect(units.map(unit => unit.serial).sort()).toEqual([
      '860000000001',
      '860000000002',
    ]);
    expect(units.every(unit => unit.status === 'in_stock')).toBe(true);
    const lines = await ledgerLines();
    expect(lines.map(line => line.quantity)).toEqual([2]);
    expect(units[0].movementId).toBe(lines[0].id);
  });

  it('should refuse a list whose count differs from the quantity and write nothing', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    const lineId = await lineIdOf(record.id);

    const attempt = receiveWith(record.id, lineId, ['860000000001']);

    await expect(attempt).rejects.toBeInstanceOf(PurchaseRecordError);
    await expect(attempt).rejects.toThrow('serial_count_mismatch');
    expect(await serialsInBusiness('biz-a')).toEqual([]);
    expect(await ledgerLines()).toEqual([]);
  });

  it('should refuse a serial that repeats within the list', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    const lineId = await lineIdOf(record.id);

    const attempt = receiveWith(record.id, lineId, [
      '860000000001',
      '860000000001',
    ]);

    await expect(attempt).rejects.toThrow('serial_repeated');
    expect(await serialsInBusiness('biz-a')).toEqual([]);
  });

  it('should refuse a serial already held by another item of the same Business', async () => {
    await asSuperuser(async () => {
      await testDb.db.insert(sku).values({
        id: SKU_B,
        businessId: 'biz-a',
        productId: PRODUCT_A,
        code: 'PHONE-B',
        unit: 'cai',
        status: 'active',
      });
    });
    const earlier = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    await receiveWith(earlier.id, await lineIdOf(earlier.id), [
      '860000000001',
      '860000000002',
    ]);

    const later = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    const attempt = receiveWith(later.id, await lineIdOf(later.id), [
      '860000000002',
      '860000000003',
    ]);

    await expect(attempt).rejects.toThrow('serial_taken');
    const units = await serialsInBusiness('biz-a');
    expect(units).toHaveLength(2);
  });

  it('should refuse a serial with a space or a symbol in it', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    const lineId = await lineIdOf(record.id);

    const attempt = receiveWith(record.id, lineId, ['86 0001', '860000000002']);

    await expect(attempt).rejects.toThrow('serial_invalid');
  });

  it('should let a Business take a serial that another Business holds', async () => {
    await asSuperuser(async () => {
      await testDb.db.insert(sku).values({
        id: SKU_B,
        businessId: 'biz-b',
        productId: PRODUCT_B,
        code: 'PHONE-B',
        unit: 'cai',
        status: 'active',
      });
    });
    // Business B's serial, held by its own unit.
    await asSuperuser(async () => {
      const [stockPlace] = await testDb.db
        .insert(stockLocation)
        .values({ businessId: 'biz-b', name: 'Kho', isDefault: true })
        .returning({ id: stockLocation.id });
      const [location] = await testDb.db
        .insert(stockMovement)
        .values({
          businessId: 'biz-b',
          skuId: SKU_B,
          locationId: stockPlace.id,
          movementType: 'receipt',
          quantity: 1,
          effectiveDate: '2026-12-15',
          createdBy: 'user-b',
        })
        .returning({ id: stockMovement.id });
      await testDb.db.insert(stockSerial).values({
        businessId: 'biz-b',
        skuId: SKU_B,
        serial: '860000000002',
        receivedMovementId: location.id,
        receivedOn: '2026-12-15',
      });
    });

    const record = await createPurchaseRecord(testDb.db, adminA, phoneInput());
    await receiveWith(record.id, await lineIdOf(record.id), [
      '860000000002',
      '860000000003',
    ]);

    const mine = await serialsInBusiness('biz-a');
    expect(mine.map(unit => unit.serial).sort()).toEqual([
      '860000000002',
      '860000000003',
    ]);
  });
});
