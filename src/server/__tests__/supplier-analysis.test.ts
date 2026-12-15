// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { supplierAnalysisQuerySchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  product,
  purchasePayment,
  purchaseRecord,
  purchaseRecordLine,
  sku,
  supplier,
  user,
} from '../database/tables';
import { readSupplierAnalysis } from '../supplier-analysis';
import { ModuleAccessError } from '../module-access';

// Supplier analysis (T-81, spec m3-suppliers "Analysis"). Every test runs as the app role, so
// RLS is in force. Expected figures are worked out by hand. "now" is 2026-12-10 12:00 in
// Vietnam, and the period is 2026-12-01 to 2026-12-10 unless a test says otherwise.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userNoAccess = { businessId: 'biz-a', userId: 'user-e' }; // no Suppliers permission

const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a'; // Xuong May Minh
const SUPPLIER_C = '30000000-0000-4000-8000-00000000000c'; // Xuong Thu Hai
const SUPPLIER_B = '30000000-0000-4000-8000-00000000000b'; // another Business
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const NOW = new Date('2026-12-10T05:00:00Z');

const query = (values: Record<string, string>) =>
  supplierAnalysisQuerySchema.parse({
    period: 'custom',
    from: '2026-12-01',
    to: '2026-12-10',
    ...values,
  });

const asSuperuser = async (write: () => Promise<unknown>): Promise<void> => {
  await testDb.client.exec('reset role');
  await write();
  await testDb.actAsApp();
};

type RecordSeed = {
  id: string;
  supplierId: string;
  number: string;
  status: 'waiting' | 'received' | 'cancelled';
  orderDate: string;
  dueDate?: string | null;
  depositAmount?: number;
  total: number;
  lines: {
    unitPrice: number;
    quantity: number;
    receivedQuantity: number | null;
  }[];
};

const seedRecord = (seed: RecordSeed) =>
  asSuperuser(async () => {
    await testDb.db.insert(purchaseRecord).values({
      id: seed.id,
      businessId: 'biz-a',
      supplierId: seed.supplierId,
      number: seed.number,
      status: seed.status,
      orderDate: seed.orderDate,
      dueDate: seed.dueDate ?? null,
      depositAmount: seed.depositAmount ?? 0,
      total: seed.total,
    });
    await testDb.db.insert(purchaseRecordLine).values(
      seed.lines.map((line, index) => ({
        businessId: 'biz-a',
        recordId: seed.id,
        lineNo: index + 1,
        skuId: SKU_A,
        unitKind: 'stock',
        conversionFactor: 1,
        quantity: line.quantity,
        stockQuantity: line.quantity,
        unitPrice: line.unitPrice,
        receivedQuantity: line.receivedQuantity,
        lineTotal: line.quantity * line.unitPrice,
      })),
    );
  });

const seedPayment = (recordId: string, amount: number) =>
  asSuperuser(() =>
    testDb.db.insert(purchasePayment).values({
      businessId: 'biz-a',
      recordId,
      amount,
      paidOn: '2026-12-05',
      source: 'cash',
      note: null,
      cancelledAt: null,
      cancelReason: null,
    }),
  );

// The records of the fixture (biz-a, Suppliers A and C):
// R1 PR-0001, A, ordered 2 Dec, received 2 x 100,000; paid 50,000 => 150,000 owed.
// R2 PR-0002, A, ordered 20 Nov (before the period), received 1 x 300,000, due 5 Dec => overdue.
// R3 PR-0003, A, ordered 9 Dec, waiting: 3 x 40,000 = 120,000 incoming.
// R4 PR-0004, C, ordered 7 Dec, received 5 x 20,000 => 100,000 owed.
// R5 PR-0005, C, cancelled on 8 Dec: counts for nothing.
const seedFixture = async () => {
  await seedRecord({
    id: '60000000-0000-4000-8000-000000000001',
    supplierId: SUPPLIER_A,
    number: 'PR-0001',
    status: 'received',
    orderDate: '2026-12-02',
    total: 200000,
    lines: [{ unitPrice: 100000, quantity: 2, receivedQuantity: 2 }],
  });
  await seedPayment('60000000-0000-4000-8000-000000000001', 50000);
  await seedRecord({
    id: '60000000-0000-4000-8000-000000000002',
    supplierId: SUPPLIER_A,
    number: 'PR-0002',
    status: 'received',
    orderDate: '2026-11-20',
    dueDate: '2026-12-05',
    total: 300000,
    lines: [{ unitPrice: 300000, quantity: 1, receivedQuantity: 1 }],
  });
  await seedRecord({
    id: '60000000-0000-4000-8000-000000000003',
    supplierId: SUPPLIER_A,
    number: 'PR-0003',
    status: 'waiting',
    orderDate: '2026-12-09',
    total: 120000,
    lines: [{ unitPrice: 40000, quantity: 3, receivedQuantity: null }],
  });
  await seedRecord({
    id: '60000000-0000-4000-8000-000000000004',
    supplierId: SUPPLIER_C,
    number: 'PR-0004',
    status: 'received',
    orderDate: '2026-12-07',
    total: 100000,
    lines: [{ unitPrice: 20000, quantity: 5, receivedQuantity: 5 }],
  });
  await seedRecord({
    id: '60000000-0000-4000-8000-000000000005',
    supplierId: SUPPLIER_C,
    number: 'PR-0005',
    status: 'cancelled',
    orderDate: '2026-12-08',
    total: 90000,
    lines: [{ unitPrice: 30000, quantity: 3, receivedQuantity: null }],
  });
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
    truncate purchase_payment, purchase_record, sku_supplier, sku_purchase_unit, sku, product,
      supplier, data_change_log, stock_movement, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values([{ id: 'user-e', name: 'User E', email: 'user-e@example.com' }]);
  await testDb.db.insert(member).values([
    {
      id: 'member-e',
      organizationId: 'biz-a',
      userId: 'user-e',
      role: 'user',
    },
  ]);
  await testDb.db.insert(supplier).values([
    { id: SUPPLIER_A, businessId: 'biz-a', name: 'Xuong May Minh' },
    { id: SUPPLIER_C, businessId: 'biz-a', name: 'Xuong Thu Hai' },
    { id: SUPPLIER_B, businessId: 'biz-b', name: 'Xuong Khac' },
  ]);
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
  await testDb.actAsApp();
});

describe('readSupplierAnalysis', () => {
  it('should total the received value in the period and show waiting records as incoming', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    // R1 200,000 + R4 100,000; R2 is before the period, R5 is cancelled.
    expect(result.figures.purchaseValue).toEqual({ amount: 300000, count: 2 });
    // R3: 3 x 40,000 still to arrive.
    expect(result.figures.incoming).toEqual({ amount: 120000, count: 1 });
  });

  it('should show what is still owed as a current figure, outside the period too', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    // R1 150,000 + R2 300,000 + R4 100,000. R2 is past its due date.
    expect(result.figures.owed).toEqual({ amount: 550000, count: 3 });
    expect(result.figures.overdue).toEqual({ amount: 300000, count: 1 });
    expect(result.figures.dueSoon).toEqual({ amount: 0, count: 0 });
  });

  it('should list each supplier with its value in the period, what it is owed and its last order', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    expect(result.suppliers.rows).toEqual([
      {
        supplierId: SUPPLIER_A,
        supplierName: 'Xuong May Minh',
        value: 200000,
        owed: 450000,
        lastOrderDate: '2026-12-02',
      },
      {
        supplierId: SUPPLIER_C,
        supplierName: 'Xuong Thu Hai',
        value: 100000,
        owed: 100000,
        lastOrderDate: '2026-12-07',
      },
    ]);
  });

  it('should list the latest purchases newest first, leaving cancelled records out', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    expect(result.latest.rows.map(row => row.recordNumber)).toEqual([
      'PR-0003',
      'PR-0004',
      'PR-0001',
    ]);
    // A received record shows what arrived; a waiting one shows its ordered total.
    expect(result.latest.rows.map(row => row.total)).toEqual([
      120000, 100000, 200000,
    ]);
  });

  it('should page the latest purchases with the page size asked for and the paging figures', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({ latestPage: '1', latestPageSize: '5' }),
      NOW,
    );

    expect(result.latest.rows).toHaveLength(3);
    expect(result.latest.paging).toEqual({
      page: 1,
      pageSize: 5,
      pageCount: 1,
      total: 3,
      from: 1,
      to: 3,
    });
  });

  it('should offer as items the products that have a received purchase line', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    // Only SKU_A was received (R1, R2, R4); the waiting and cancelled lines do not count.
    expect(result.items).toEqual([
      { skuId: SKU_A, code: 'AO-01', name: 'Ao so mi' },
    ]);
  });

  it('should leave the price history out until an item is chosen', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    expect(result.history).toBeNull();
  });

  it('should show the received unit prices of the chosen item, newest first', async () => {
    await seedFixture();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({ item: SKU_A }),
      NOW,
    );

    expect(result.history?.rows).toEqual([
      {
        recordNumber: 'PR-0004',
        orderDate: '2026-12-07',
        supplierName: 'Xuong Thu Hai',
        unitPrice: 20000,
        purchaseUnitName: null,
      },
      {
        recordNumber: 'PR-0001',
        orderDate: '2026-12-02',
        supplierName: 'Xuong May Minh',
        unitPrice: 100000,
        purchaseUnitName: null,
      },
    ]);
  });

  it('should keep another Business purchases out of every figure and list', async () => {
    await seedFixture();
    await testDb.client.exec('reset role');
    await testDb.db.insert(purchaseRecord).values({
      id: '60000000-0000-4000-8000-0000000000b1',
      businessId: 'biz-b',
      supplierId: SUPPLIER_B,
      number: 'PR-B001',
      status: 'received',
      orderDate: '2026-12-03',
      total: 9000000,
    });
    await testDb.actAsApp();

    const result = await readSupplierAnalysis(
      testDb.db,
      adminA,
      query({}),
      NOW,
    );

    expect(result.figures.purchaseValue.amount).toBe(300000);
    expect(result.latest.rows.map(row => row.recordNumber)).not.toContain(
      'PR-B001',
    );
    expect(result.suppliers.rows.map(row => row.supplierId)).not.toContain(
      SUPPLIER_B,
    );
  });

  it('should refuse a User without the Suppliers permission', async () => {
    await seedFixture();

    await expect(
      readSupplierAnalysis(testDb.db, userNoAccess, query({}), NOW),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      readSupplierAnalysis(testDb.db, userNoAccess, query({}), NOW),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});
