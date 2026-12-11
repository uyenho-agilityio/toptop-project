// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPurchaseRecordInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  product,
  purchaseRecordLine,
  sku,
  skuPurchaseUnit,
  supplier,
} from '../database/tables';
import { createPurchaseRecord } from '../purchase-records';

// Row-level security and column grants on a purchase record line (T-79, spec Q-FND-2).
// The app role may only set the received quantity of a line; it cannot change a price, and a
// Business never reaches another Business's line.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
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

const createRecord = () =>
  createPurchaseRecord(
    testDb.db,
    adminA,
    createPurchaseRecordInputSchema.parse({
      supplierId: SUPPLIER_A,
      orderDate: '2026-12-01',
      dueDate: null,
      depositAmount: 0,
      lines: [
        { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 25000 },
      ],
    }),
  );

const firstLineId = async (recordId: string) => {
  await testDb.client.exec('reset role;');
  const [line] = await testDb.db
    .select({ id: purchaseRecordLine.id })
    .from(purchaseRecordLine)
    .where(eq(purchaseRecordLine.recordId, recordId));
  await testDb.actAsApp();
  return line.id;
};

describe('purchase_record_line, app role', () => {
  it('should refuse to change the price of a line', async () => {
    const record = await createRecord();
    const lineId = await firstLineId(record.id);

    const attempt = withBusiness(testDb.db, adminA, context =>
      context.tx
        .update(purchaseRecordLine)
        .set({ unitPrice: 1 })
        .where(eq(purchaseRecordLine.id, lineId)),
    );

    await expect(attempt).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('should set the received quantity of its own line', async () => {
    const record = await createRecord();
    const lineId = await firstLineId(record.id);

    const rows = await withBusiness(testDb.db, adminA, context =>
      context.tx
        .update(purchaseRecordLine)
        .set({ receivedQuantity: 7 })
        .where(eq(purchaseRecordLine.id, lineId))
        .returning({ receivedQuantity: purchaseRecordLine.receivedQuantity }),
    );

    expect(rows).toEqual([{ receivedQuantity: 7 }]);
  });

  it('should not reach a line of another Business', async () => {
    const record = await createRecord();
    const lineId = await firstLineId(record.id);

    const rows = await withBusiness(testDb.db, adminB, context =>
      context.tx
        .update(purchaseRecordLine)
        .set({ receivedQuantity: 9 })
        .where(eq(purchaseRecordLine.id, lineId))
        .returning({ id: purchaseRecordLine.id }),
    );

    expect(rows).toEqual([]);
  });
});
