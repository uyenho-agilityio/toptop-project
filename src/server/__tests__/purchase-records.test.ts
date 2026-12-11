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
  dataChangeLog,
  member,
  memberPermission,
  product,
  purchaseRecord,
  skuSupplier,
  sku,
  skuPurchaseUnit,
  stockMovement,
  supplier,
  user,
} from '../database/tables';
import { ModuleAccessError } from '../module-access';
import {
  cancelPurchaseRecord,
  createPurchaseRecord,
  listPurchaseRecords,
  updatePurchaseRecord,
  waitingQuantityBySku,
} from '../purchase-records';

// Purchase records (T-77, spec m3-suppliers, Q-PUR-1, Q-PUR-3, Q-PAY-4, P-PUR-1, Q-SUP-1).
// Every test runs as the app role, so RLS is in force. Expected figures are worked out by
// hand from the rules.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' }; // Suppliers permission, not Admin
const userD = { businessId: 'biz-a', userId: 'user-d' }; // no permission

const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SUPPLIER_OFF = '30000000-0000-4000-8000-00000000000b';
const SUPPLIER_C = '30000000-0000-4000-8000-00000000000e';
const SUPPLIER_B = '30000000-0000-4000-8000-00000000000c';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const SKU_DRAFT = '40000000-0000-4000-8000-00000000000d';
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';

// A record from the form's values: one stock-unit line and one purchase-unit line.
const recordInput = (overrides: Record<string, unknown> = {}) =>
  createPurchaseRecordInputSchema.parse({
    supplierId: SUPPLIER_A,
    orderDate: '2026-12-01',
    dueDate: null,
    depositAmount: 50000,
    lines: [
      { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 25000 },
      { skuId: SKU_A, quantity: 2, unitKind: 'purchase', unitPrice: 300000 },
    ],
    ...overrides,
  });

// Reads a table as the superuser (no Business set on this connection), then returns
// to the app role.
const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate purchase_record, sku_supplier, sku_purchase_unit, sku, product,
      supplier, data_change_log, stock_movement, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-c', name: 'User C', email: 'user-c@example.com' },
    { id: 'user-d', name: 'User D', email: 'user-d@example.com' },
  ]);
  await testDb.db.insert(member).values([
    { id: 'member-c', organizationId: 'biz-a', userId: 'user-c', role: 'user' },
    { id: 'member-d', organizationId: 'biz-a', userId: 'user-d', role: 'user' },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'supplier',
    levelCode: 'view',
  });
  await testDb.db.insert(supplier).values([
    { id: SUPPLIER_A, businessId: 'biz-a', name: 'Xuong May Minh' },
    {
      id: SUPPLIER_OFF,
      businessId: 'biz-a',
      name: 'Xuong Cu',
      status: 'inactive',
    },
    { id: SUPPLIER_C, businessId: 'biz-a', name: 'Xuong Hop Nhat' },
    { id: SUPPLIER_B, businessId: 'biz-b', name: 'Xuong May Biz B' },
  ]);
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_ID, businessId: 'biz-a', name: 'Ao so mi' });
  await testDb.db.insert(sku).values([
    {
      id: SKU_A,
      businessId: 'biz-a',
      productId: PRODUCT_ID,
      code: 'AO-01',
      unit: 'cai',
      status: 'active',
    },
    {
      id: SKU_DRAFT,
      businessId: 'biz-a',
      productId: PRODUCT_ID,
      code: 'AO-02',
      unit: 'cai',
      status: 'draft',
    },
  ]);
  // A purchase unit "box" of 12 pieces for SKU_A.
  await testDb.db
    .insert(skuPurchaseUnit)
    .values({ businessId: 'biz-a', skuId: SKU_A, name: 'box', factor: 12 });
  await testDb.actAsApp();
});

describe('createPurchaseRecord', () => {
  it('should save a waiting record with its lines, totals and number PO-0001', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    // 10 x 25,000 = 250,000; 2 boxes x 300,000 = 600,000; total 850,000.
    expect(saved).toMatchObject({
      number: 'PO-0001',
      status: 'waiting',
      supplierId: SUPPLIER_A,
      orderDate: '2026-12-01',
      dueDate: null,
      depositAmount: 50000,
      total: 850000,
    });
    // The box line stores the factor 12 at that time: 2 x 12 = 24 pieces incoming.
    expect(saved.lines).toEqual([
      expect.objectContaining({
        skuId: SKU_A,
        unitKind: 'stock',
        conversionFactor: 1,
        stockQuantity: 10,
        lineTotal: 250000,
      }),
      expect.objectContaining({
        skuId: SKU_A,
        unitKind: 'purchase',
        purchaseUnitName: 'box',
        conversionFactor: 12,
        stockQuantity: 24,
        lineTotal: 600000,
      }),
    ]);
  });

  it('should number the next record PO-0002', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());
    const second = await createPurchaseRecord(testDb.db, adminA, recordInput());

    expect(second.number).toBe('PO-0002');
  });

  it('should add no stock movement and count the lines as incoming', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());

    const movements = await asSuperuser(() =>
      testDb.db.select().from(stockMovement),
    );
    expect(movements).toEqual([]);
    expect(await waitingQuantityBySku(testDb.db, adminA)).toEqual({
      [SKU_A]: 34,
    });
  });

  it('should keep the factor of a purchase unit at the time of the record', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    await asSuperuser(() =>
      testDb.db
        .update(skuPurchaseUnit)
        .set({ factor: 6 })
        .where(eq(skuPurchaseUnit.skuId, SKU_A)),
    );

    const [read] = (await listPurchaseRecords(testDb.db, adminA)).records;
    expect(read.id).toBe(saved.id);
    expect(read.lines[1].conversionFactor).toBe(12);
  });

  it('should set the first supplier of an item as its main supplier and leave it unchanged after', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());
    await createPurchaseRecord(
      testDb.db,
      adminA,
      recordInput({ supplierId: SUPPLIER_OFF }),
    ).catch(() => undefined);
    await createPurchaseRecord(
      testDb.db,
      adminA,
      recordInput({ supplierId: SUPPLIER_A }),
    );

    const links = await asSuperuser(() => testDb.db.select().from(skuSupplier));
    expect(links).toEqual([
      expect.objectContaining({
        skuId: SKU_A,
        supplierId: SUPPLIER_A,
        isMain: true,
      }),
    ]);
  });

  it('should refuse an inactive supplier and a draft or inactive item', async () => {
    await expect(
      createPurchaseRecord(
        testDb.db,
        adminA,
        recordInput({ supplierId: SUPPLIER_OFF }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      createPurchaseRecord(
        testDb.db,
        adminA,
        recordInput({
          lines: [
            {
              skuId: SKU_DRAFT,
              quantity: 1,
              unitKind: 'stock',
              unitPrice: 1000,
            },
          ],
          depositAmount: 0,
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse a supplier of another Business', async () => {
    await expect(
      createPurchaseRecord(
        testDb.db,
        adminA,
        recordInput({ supplierId: SUPPLIER_B }),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should refuse a User who is not an Admin, and log only the created record', async () => {
    await expect(
      createPurchaseRecord(testDb.db, userC, recordInput()),
    ).rejects.toBeInstanceOf(ModuleAccessError);

    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());
    const logged = await asSuperuser(() =>
      testDb.db.select().from(dataChangeLog),
    );
    expect(logged).toEqual([
      expect.objectContaining({
        action: 'purchase_record.created',
        recordType: 'purchase_record',
        recordId: saved.id,
        businessId: 'biz-a',
        actorUserId: 'user-a',
      }),
    ]);
  });
});

describe('listPurchaseRecords', () => {
  it('should list the records to a User with the Suppliers permission', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());

    const page = await listPurchaseRecords(testDb.db, userC);
    expect(page.records).toHaveLength(1);
  });

  it('should refuse a User without the Suppliers permission', async () => {
    await expect(listPurchaseRecords(testDb.db, userD)).rejects.toBeInstanceOf(
      ModuleAccessError,
    );
  });

  it('should show no records of another Business', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());

    const page = await listPurchaseRecords(testDb.db, adminB);
    expect(page.records).toEqual([]);
  });
});

describe('updatePurchaseRecord and cancelPurchaseRecord', () => {
  it('should recalculate a waiting record and keep its main supplier when the supplier changes', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    // One box at 300,000; no deposit; due 2026-12-20; supplier changed to Xuong Cu... of
    // the same Business, which is still active.
    const edited = await updatePurchaseRecord(
      testDb.db,
      adminA,
      saved.id,
      recordInput({
        supplierId: SUPPLIER_C,
        dueDate: '2026-12-20',
        depositAmount: 0,
        lines: [
          {
            skuId: SKU_A,
            quantity: 1,
            unitKind: 'purchase',
            unitPrice: 300000,
          },
        ],
      }),
    );

    expect(edited).toMatchObject({
      total: 300000,
      depositAmount: 0,
      dueDate: '2026-12-20',
    });
    expect(await waitingQuantityBySku(testDb.db, adminA)).toEqual({
      [SKU_A]: 12,
    });
    const links = await asSuperuser(() => testDb.db.select().from(skuSupplier));
    expect(links).toEqual([
      expect.objectContaining({ supplierId: SUPPLIER_A, isMain: true }),
    ]);
  });

  it('should cancel a waiting record, keep the row, and refuse further edits', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    const cancelled = await cancelPurchaseRecord(testDb.db, adminA, saved.id);
    expect(cancelled).toMatchObject({ id: saved.id, status: 'cancelled' });
    expect(await waitingQuantityBySku(testDb.db, adminA)).toEqual({});

    await expect(
      updatePurchaseRecord(testDb.db, adminA, saved.id, recordInput()),
    ).rejects.toMatchObject({ status: 409 });
    const rows = await asSuperuser(() =>
      testDb.db.select().from(purchaseRecord),
    );
    expect(rows).toHaveLength(1);
  });

  it('should refuse editing or cancelling by a User who is not an Admin', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    await expect(
      updatePurchaseRecord(testDb.db, userC, saved.id, recordInput()),
    ).rejects.toBeInstanceOf(ModuleAccessError);
    await expect(
      cancelPurchaseRecord(testDb.db, userC, saved.id),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });

  it('should refuse a record of another Business', async () => {
    const saved = await createPurchaseRecord(testDb.db, adminA, recordInput());

    await expect(
      cancelPurchaseRecord(testDb.db, adminB, saved.id),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('listPurchaseRecords main suppliers', () => {
  it('should give each item its main supplier for the form to pre-fill', async () => {
    await createPurchaseRecord(testDb.db, adminA, recordInput());

    const page = await listPurchaseRecords(testDb.db, userC);
    expect(page.mainSuppliers).toEqual({ [SKU_A]: SUPPLIER_A });
  });
});
