// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import { ModuleAccessError } from '../module-access';
import { readPayables } from '../payables';

// Payables and payments due (T-80, spec m3-suppliers, Q-PAY-3, Q-PERM-2, Q-PERM-3). Every test
// runs as the app role, so RLS is in force. Expected figures are worked out by hand.
// "now" is 2026-12-10 12:00 in Vietnam (05:00 UTC), so today is 2026-12-10.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userNoAccess = { businessId: 'biz-a', userId: 'user-e' }; // no Suppliers permission

const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SUPPLIER_B = '30000000-0000-4000-8000-00000000000b';
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const SKU_B = '40000000-0000-4000-8000-00000000000b';
const PRODUCT_B = '50000000-0000-4000-8000-000000000002';
const NOW = new Date('2026-12-10T05:00:00Z');

// Writes as the superuser (no Business set on this connection), then returns to the app role.
const asSuperuser = async (write: () => Promise<unknown>): Promise<void> => {
  await testDb.client.exec('reset role');
  await write();
  await testDb.actAsApp();
};

type RecordSeed = {
  id: string;
  businessId?: string;
  supplierId?: string;
  number: string;
  status?: 'waiting' | 'received' | 'cancelled';
  dueDate?: string | null;
  depositAmount?: number;
  total: number;
};

type LineSeed = {
  quantity: number;
  unitPrice: number;
  receivedQuantity: number | null;
};

const seedRecord = (seed: RecordSeed, lines?: LineSeed[]) =>
  asSuperuser(async () => {
    await testDb.db.insert(purchaseRecord).values({
      id: seed.id,
      businessId: seed.businessId ?? 'biz-a',
      supplierId: seed.supplierId ?? SUPPLIER_A,
      number: seed.number,
      status: seed.status ?? 'received',
      orderDate: '2026-12-01',
      dueDate: seed.dueDate ?? null,
      depositAmount: seed.depositAmount ?? 0,
      total: seed.total,
    });
    // A received record always has its lines; by default one line worth the whole total.
    const received = lines ?? [
      { quantity: 1, unitPrice: seed.total, receivedQuantity: 1 },
    ];
    await testDb.db.insert(purchaseRecordLine).values(
      received.map((line, index) => ({
        businessId: seed.businessId ?? 'biz-a',
        recordId: seed.id,
        lineNo: index + 1,
        skuId: seed.businessId === 'biz-b' ? SKU_B : SKU_A,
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

const seedPayment = (recordId: string, amount: number, cancelled = false) =>
  asSuperuser(() =>
    testDb.db.insert(purchasePayment).values({
      businessId: 'biz-a',
      recordId,
      amount,
      paidOn: '2026-12-05',
      source: 'cash',
      note: null,
      cancelledAt: cancelled ? new Date('2026-12-06T03:00:00Z') : null,
      cancelReason: cancelled ? 'Entered twice' : null,
    }),
  );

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
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_B, businessId: 'biz-b', name: 'Ao khac' });
  await testDb.db.insert(sku).values({
    id: SKU_B,
    businessId: 'biz-b',
    productId: PRODUCT_B,
    code: 'AO-B1',
    unit: 'cai',
    status: 'active',
  });
  await testDb.actAsApp();
});

describe('readPayables', () => {
  it('should add up only received records, leaving waiting records out', async () => {
    // Received: 850,000 total, 50,000 deposit, 300,000 paid: 500,000 owed.
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000001',
      number: 'PR-0001',
      total: 850000,
      depositAmount: 50000,
    });
    await seedPayment('60000000-0000-4000-8000-000000000001', 300000);
    // Waiting: 100,000 total, not payable.
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000002',
      number: 'PR-0002',
      status: 'waiting',
      total: 100000,
    });

    const result = await readPayables(testDb.db, adminA, NOW);

    expect(result.owed).toEqual({ amount: 500000, count: 1 });
  });

  it('should count a cancelled payment again in the amount still owed', async () => {
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000003',
      number: 'PR-0003',
      total: 100000,
    });
    await seedPayment('60000000-0000-4000-8000-000000000003', 40000);
    await seedPayment('60000000-0000-4000-8000-000000000003', 60000, true);

    const result = await readPayables(testDb.db, adminA, NOW);

    // 100,000 - 40,000 (the 60,000 payment is cancelled) = 60,000 owed.
    expect(result.owed).toEqual({ amount: 60000, count: 1 });
  });

  it('should split due soon and overdue by the Vietnam calendar day', async () => {
    // Today 2026-12-10. Due 2026-12-17 is 7 days ahead: due soon.
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000004',
      number: 'PR-0004',
      total: 30000,
      dueDate: '2026-12-17',
    });
    // Due 2026-12-09 is before today: overdue.
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000005',
      number: 'PR-0005',
      total: 20000,
      dueDate: '2026-12-09',
    });
    // Due 2026-12-18 is 8 days ahead: still owed only.
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000006',
      number: 'PR-0006',
      total: 10000,
      dueDate: '2026-12-18',
    });

    const result = await readPayables(testDb.db, adminA, NOW);

    expect(result.dueSoon).toEqual({ amount: 30000, count: 1 });
    expect(result.overdue).toEqual({ amount: 20000, count: 1 });
    expect(result.owed).toEqual({ amount: 60000, count: 3 });
  });

  it('should bill a received record at the quantity that arrived, not the ordered total', async () => {
    // Ordered 10 at 50,000 (500,000); only 8 arrived, so the bill is 8 x 50,000 = 400,000.
    await seedRecord(
      {
        id: '60000000-0000-4000-8000-00000000000b',
        number: 'PR-000B',
        total: 500000,
      },
      [{ quantity: 10, unitPrice: 50000, receivedQuantity: 8 }],
    );

    const result = await readPayables(testDb.db, adminA, NOW);

    expect(result.owed).toEqual({ amount: 400000, count: 1 });
  });

  it('should leave out cancelled purchase records', async () => {
    await seedRecord({
      id: '60000000-0000-4000-8000-00000000000a',
      number: 'PR-000A',
      status: 'cancelled',
      total: 100000,
      dueDate: '2026-12-01',
    });

    const result = await readPayables(testDb.db, adminA, NOW);

    expect(result.owed).toEqual({ amount: 0, count: 0 });
    expect(result.overdue).toEqual({ amount: 0, count: 0 });
  });

  it('should leave out received records of another Business', async () => {
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000008',
      businessId: 'biz-b',
      supplierId: SUPPLIER_B,
      number: 'PR-B-0001',
      total: 999000,
    });

    const result = await readPayables(testDb.db, adminA, NOW);

    expect(result.owed).toEqual({ amount: 0, count: 0 });
  });

  it('should refuse a User without the Suppliers permission', async () => {
    await seedRecord({
      id: '60000000-0000-4000-8000-000000000009',
      number: 'PR-0009',
      total: 100000,
    });

    await expect(
      readPayables(testDb.db, userNoAccess, NOW),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});
