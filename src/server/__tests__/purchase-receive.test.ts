// @vitest-environment node
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { and, eq } from 'drizzle-orm';
import { createPurchaseRecordInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  memberPermission,
  product,
  purchaseRecord,
  purchaseRecordLine,
  sku,
  skuPurchaseUnit,
  stockLocation,
  stockMovement,
  supplier,
  user,
} from '../database/tables';
import {
  createPurchaseRecord,
  PurchaseRecordError,
  updatePurchaseRecord,
} from '../purchase-records';
import { recordPayment } from '../purchase-payments';
import { receiveRecord } from '../purchase-receive';
import { reverseMovement } from '../stock-movements';

// Receiving a purchase record (T-79, spec m3-suppliers, Q-PUR-1, Q-PUR-2, Q-ANL-1,
// P-VAL-3, P-VAL-4). Every test runs as the app role, so RLS is in force. Figures are worked
// out by hand from the rules. Covers seams 3, 4 and 6 of the plan.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';

// One stock-unit line (10 at 25,000) and one purchase-unit line (2 boxes of 12 at 300,000).
// Stock in: 10 + 24 = 34 units, value 250,000 + 600,000 = 850,000.
const recordInput = () =>
  createPurchaseRecordInputSchema.parse({
    supplierId: SUPPLIER_A,
    orderDate: '2026-12-01',
    dueDate: null,
    depositAmount: 0,
    lines: [
      { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 25000 },
      { skuId: SKU_A, quantity: 2, unitKind: 'purchase', unitPrice: 300000 },
    ],
  });

// Sets the tracking mode of the product as the superuser (the app role may not see it yet).
const setTrackingMode = (mode: 'lot' | 'serial') =>
  asSuperuser(async () => {
    await testDb.db
      .update(product)
      .set({ trackingMode: mode })
      .where(eq(product.id, PRODUCT_ID));
  });

const oneLine = () => ({
  ...recordInput(),
  lines: [
    {
      skuId: SKU_A,
      quantity: 10,
      unitKind: 'stock' as const,
      unitPrice: 25000,
    },
  ],
});

const receiveAll = (lines: { lineId: string; receivedQuantity: number }[]) => ({
  lines: lines.map(line => ({
    ...line,
    lotCode: null,
    expiryDate: null,
    serials: [],
  })),
});

const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

const skuRow = () =>
  asSuperuser(async () => {
    const [row] = await testDb.db
      .select({
        stockValue: sku.stockValue,
        unpricedQuantity: sku.unpricedQuantity,
      })
      .from(sku)
      .where(eq(sku.id, SKU_A));
    return row;
  });

const onHand = () =>
  asSuperuser(async () => {
    const rows = await testDb.db
      .select({ quantity: stockMovement.quantity })
      .from(stockMovement)
      .where(eq(stockMovement.skuId, SKU_A));
    return rows.reduce((sum, row) => sum + row.quantity, 0);
  });

// Puts stock on hand before the test: a ledger line with its value (null means no cost).
const seedStock = (quantity: number, value: number | null, unpriced = 0) =>
  asSuperuser(async () => {
    const [location] = await testDb.db
      .insert(stockLocation)
      .values({ businessId: 'biz-a', name: 'Default', isDefault: true })
      .returning({ id: stockLocation.id });
    await testDb.db.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId: SKU_A,
      locationId: location.id,
      movementType: 'receipt',
      quantity,
      effectiveDate: '2026-12-01',
      createdBy: 'user-a',
      value,
    });
    await testDb.db
      .update(sku)
      .set({ stockValue: value ?? 0, unpricedQuantity: unpriced })
      .where(eq(sku.id, SKU_A));
  });

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate purchase_payment, purchase_record, purchase_record_line, sku_supplier,
      sku_purchase_unit, sku, product, supplier, data_change_log, stock_movement,
      stock_location, stock_lot, member_permission, member, invitation, shop,
      organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values([{ id: 'user-c', name: 'User C', email: 'user-c@example.com' }]);
  await testDb.db.insert(member).values([
    {
      id: 'member-c',
      organizationId: 'biz-a',
      userId: 'user-c',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'supplier',
    levelCode: 'view',
  });
  await testDb.db
    .insert(supplier)
    .values([{ id: SUPPLIER_A, businessId: 'biz-a', name: 'Xuong May Minh' }]);
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_ID, businessId: 'biz-a', name: 'Ao so mi' });
  await testDb.db.insert(sku).values({
    id: SKU_A,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
    status: 'active',
  });
  await testDb.db
    .insert(skuPurchaseUnit)
    .values({ businessId: 'biz-a', skuId: SKU_A, name: 'box', factor: 12 });
  await testDb.actAsApp();
});

const lineIdsOf = (recordId: string) =>
  asSuperuser(async () => {
    const rows = await testDb.db
      .select({ id: purchaseRecordLine.id, lineNo: purchaseRecordLine.lineNo })
      .from(purchaseRecordLine)
      .where(eq(purchaseRecordLine.recordId, recordId))
      .orderBy(purchaseRecordLine.lineNo);
    return rows.map(row => row.id);
  });

describe('receiveRecord', () => {
  it('should add the stock and its value, and mark the record received', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);

    const after = await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    expect(after.status).toBe('received');
    expect(await onHand()).toBe(34);
    expect(await skuRow()).toMatchObject({
      stockValue: 850000,
      unpricedQuantity: 0,
    });
  });

  it('should recalculate the value on each receipt and never store a unit price', async () => {
    const first = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(first.id);
    await receiveRecord(
      testDb.db,
      adminA,
      first.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    const second = await createPurchaseRecord(testDb.db, adminA, {
      ...recordInput(),
      lines: [
        { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 30000 },
      ],
    });
    const secondLine = (await lineIdsOf(second.id)).at(-1) as string;
    await receiveRecord(
      testDb.db,
      adminA,
      second.id,
      receiveAll([{ lineId: secondLine, receivedQuantity: 10 }]),
    );

    // 850,000 + 300,000 = 1,150,000 over 44 units: the average is the value over the quantity.
    expect(await onHand()).toBe(44);
    expect(await skuRow()).toMatchObject({ stockValue: 1150000 });
  });

  it('should refuse to receive a record twice, which also means no edit once received', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);
    const lines = receiveAll([
      { lineId: lineA, receivedQuantity: 10 },
      { lineId: lineB, receivedQuantity: 2 },
    ]);
    await receiveRecord(testDb.db, adminA, record.id, lines);

    await expect(
      receiveRecord(testDb.db, adminA, record.id, lines),
    ).rejects.toBeInstanceOf(PurchaseRecordError);
    await expect(
      updatePurchaseRecord(testDb.db, adminA, record.id, recordInput()),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse a line that is not on the record and leave no stock behind', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA] = await lineIdsOf(record.id);

    await expect(
      receiveRecord(
        testDb.db,
        adminA,
        record.id,
        receiveAll([
          { lineId: lineA, receivedQuantity: 10 },
          {
            lineId: '99999999-0000-4000-8000-000000000999',
            receivedQuantity: 2,
          },
        ]),
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect(await onHand()).toBe(0);
    expect(await skuRow()).toMatchObject({ stockValue: 0 });
  });

  it('should require an expiry date for a lot item', async () => {
    await setTrackingMode('lot');
    const record = await createPurchaseRecord(testDb.db, adminA, oneLine());
    const [lineA] = await lineIdsOf(record.id);

    await expect(
      receiveRecord(
        testDb.db,
        adminA,
        record.id,
        receiveAll([{ lineId: lineA, receivedQuantity: 10 }]),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse a serial item received without its serials (T-136)', async () => {
    await setTrackingMode('serial');
    const record = await createPurchaseRecord(testDb.db, adminA, oneLine());
    const [lineA] = await lineIdsOf(record.id);

    await expect(
      receiveRecord(
        testDb.db,
        adminA,
        record.id,
        receiveAll([{ lineId: lineA, receivedQuantity: 10 }]),
      ),
    ).rejects.toMatchObject({ status: 400, message: 'serial_count_mismatch' });
  });

  it('should give the missing units the latest average when stock is negative (P-VAL-4)', async () => {
    // Two units left with no priced stock: they leave a stock of -2 with no value (known part only).
    await seedStock(-2, 0);
    const record = await createPurchaseRecord(testDb.db, adminA, {
      ...recordInput(),
      lines: [
        { skuId: SKU_A, quantity: 5, unitKind: 'stock', unitPrice: 1500 },
      ],
    });
    const [lineA] = await lineIdsOf(record.id);

    await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([{ lineId: lineA, receivedQuantity: 5 }]),
    );

    // The 2 shortfall units are priced at this receipt's 1,500 (3,000) and that cost leaves the
    // receipt value: 7,500 - 3,000 = 4,500 over 3 units, an average of 1,500.
    expect(await onHand()).toBe(3);
    expect(await skuRow()).toMatchObject({ stockValue: 4500 });
  });

  it('should give the first receipt cost to units that have none (P-VAL-3)', async () => {
    // Four opening units with no cost (value null), counted as stock but not as value.
    await seedStock(4, null, 4);
    const record = await createPurchaseRecord(testDb.db, adminA, {
      ...recordInput(),
      lines: [
        { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 25000 },
      ],
    });
    const [lineA] = await lineIdsOf(record.id);

    await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([{ lineId: lineA, receivedQuantity: 10 }]),
    );

    // The 4 opening units take 25,000 each (100,000) plus the 10 received (250,000).
    expect(await onHand()).toBe(14);
    expect(await skuRow()).toMatchObject({
      stockValue: 350000,
      unpricedQuantity: 0,
    });
  });

  it('should fix a received line with an adjustment, not an edit (Q-PUR-2)', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);
    await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );
    // The 10 stock units of line A were received as one receipt line; it is reversed.
    const receiptId = await asSuperuser(async () => {
      const [row] = await testDb.db
        .select({ id: stockMovement.id })
        .from(stockMovement)
        .where(
          and(
            eq(stockMovement.skuId, SKU_A),
            eq(stockMovement.movementType, 'receipt'),
            eq(stockMovement.quantity, 10),
          ),
        );
      return row.id;
    });

    await reverseMovement(testDb.db, adminA, receiptId, {
      reasonCode: 'supplier_short',
    });

    // 34 units in, 10 taken back by the adjustment: 24 left, worth 600,000 (line B only).
    expect(await onHand()).toBe(24);
    expect(await skuRow()).toMatchObject({ stockValue: 600000 });
  });

  it('should undo the stock, its value and the lines when the record cannot be marked received', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);
    // A trigger makes the last write of the receipt fail, after the stock is added.
    await asSuperuser(() =>
      testDb.client.exec(
        `CREATE FUNCTION block_record_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'record blocked'; END $$; CREATE TRIGGER block_record_update BEFORE UPDATE ON purchase_record FOR EACH ROW EXECUTE FUNCTION block_record_update();`,
      ),
    );

    try {
      await expect(
        receiveRecord(
          testDb.db,
          adminA,
          record.id,
          receiveAll([
            { lineId: lineA, receivedQuantity: 10 },
            { lineId: lineB, receivedQuantity: 2 },
          ]),
        ),
      ).rejects.toThrow();
    } finally {
      await asSuperuser(() =>
        testDb.client.exec(
          'DROP TRIGGER block_record_update ON purchase_record; DROP FUNCTION block_record_update();',
        ),
      );
    }

    expect(await onHand()).toBe(0);
    expect(await skuRow()).toMatchObject({ stockValue: 0 });
    const lines = await lineIdsOf(record.id);
    expect(lines).toEqual([lineA, lineB]);
    const received = await asSuperuser(() =>
      testDb.db
        .select({ receivedQuantity: purchaseRecordLine.receivedQuantity })
        .from(purchaseRecordLine)
        .where(eq(purchaseRecordLine.recordId, record.id)),
    );
    expect(received.map(row => row.receivedQuantity)).toEqual([null, null]);
  });

  it('should value the receipt at the purchase price of each line', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);

    await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    // 10 at 25,000 and 2 boxes at 300,000: the receipt carries the line prices as its value.
    const receiptValue = await asSuperuser(async () => {
      const rows = await testDb.db
        .select({ value: stockMovement.value })
        .from(stockMovement)
        .where(
          and(
            eq(stockMovement.skuId, SKU_A),
            eq(stockMovement.movementType, 'receipt'),
          ),
        );
      return rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
    });
    expect(receiptValue).toBe(850000);
  });

  it('should refuse an Admin of another Business and leave the record waiting', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);

    const attempt = receiveRecord(
      testDb.db,
      adminB,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    await expect(attempt).rejects.toMatchObject({ status: 404 });
    const status = await asSuperuser(async () => {
      const [row] = await testDb.db
        .select({ status: purchaseRecord.status })
        .from(purchaseRecord)
        .where(eq(purchaseRecord.id, record.id));
      return row.status;
    });
    expect(status).toBe('waiting');
    expect(await onHand()).toBe(0);
  });

  it('should owe only the received total when fewer units arrive', async () => {
    // Ordered 850,000; 8 of 10 stock units (8 x 25,000) and both boxes (2 x 300,000) arrived.
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);

    const after = await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 8 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    expect(after).toMatchObject({ amountOwed: 800000 });
  });

  it('should still take a payment after receipt (D2)', async () => {
    const record = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const [lineA, lineB] = await lineIdsOf(record.id);
    await receiveRecord(
      testDb.db,
      adminA,
      record.id,
      receiveAll([
        { lineId: lineA, receivedQuantity: 10 },
        { lineId: lineB, receivedQuantity: 2 },
      ]),
    );

    const after = await recordPayment(testDb.db, adminA, record.id, {
      amount: 300000,
      paidOn: '2026-12-02',
      source: 'cash',
      note: null,
    });

    expect(after.status).toBe('received');
    expect(after).toMatchObject({ amountOwed: 550000 });
  });
});
