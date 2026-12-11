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
  purchasePayment,
  sku,
  skuPurchaseUnit,
  supplier,
  user,
} from '../database/tables';
import { cancelPayment, recordPayment } from '../purchase-payments';
import {
  cancelPurchaseRecord,
  createPurchaseRecord,
  listPurchaseRecords,
  PurchaseRecordError,
} from '../purchase-records';

// Payments on a purchase record (T-78, spec m3-suppliers, Q-PAY-1, Q-PAY-2, Q-PERM-2).
// Every test runs as the app role, so RLS is in force. Expected figures are worked out by
// hand from the rules.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' }; // Suppliers permission, not Admin

const SUPPLIER_A = '30000000-0000-4000-8000-00000000000a';
const SKU_A = '40000000-0000-4000-8000-00000000000a';
const PRODUCT_ID = '50000000-0000-4000-8000-000000000001';

// A record from the form's values: one stock-unit line and one purchase-unit line.
// Total 850,000 (250,000 + 600,000) and deposit 50,000, so 800,000 is owed at the start.
const recordInput = () =>
  createPurchaseRecordInputSchema.parse({
    supplierId: SUPPLIER_A,
    orderDate: '2026-12-01',
    dueDate: null,
    depositAmount: 50000,
    lines: [
      { skuId: SKU_A, quantity: 10, unitKind: 'stock', unitPrice: 25000 },
      { skuId: SKU_A, quantity: 2, unitKind: 'purchase', unitPrice: 300000 },
    ],
  });

// Reads a table as the superuser (no Business set on this connection), then returns
// to the app role.
const asSuperuser = async <T>(read: () => Promise<T>): Promise<T> => {
  await testDb.client.exec('reset role');
  const rows = await read();
  await testDb.actAsApp();
  return rows;
};

const payment = (overrides: Record<string, unknown> = {}) => ({
  amount: 300000,
  paidOn: '2026-12-05',
  source: 'cash' as const,
  note: null,
  ...overrides,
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
    truncate purchase_payment, purchase_record, sku_supplier, sku_purchase_unit, sku, product,
      supplier, data_change_log, stock_movement, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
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

const waitingRecord = () =>
  createPurchaseRecord(testDb.db, adminA, recordInput());

describe('recordPayment', () => {
  it('should record a payment and show what is still owed after the deposit', async () => {
    const record = await waitingRecord();

    const after = await recordPayment(testDb.db, adminA, record.id, payment());

    // 850,000 - 50,000 deposit - 300,000 paid = 500,000 owed.
    expect(after).toMatchObject({
      amountOwed: 500000,
      paymentStatus: 'partly_paid',
      payments: [
        expect.objectContaining({
          amount: 300000,
          source: 'cash',
          cancelledAt: null,
        }),
      ],
    });
  });

  it('should refuse a payment above the amount owed', async () => {
    const record = await waitingRecord();

    await expect(
      recordPayment(testDb.db, adminA, record.id, payment({ amount: 800001 })),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should show Paid in full when the payments cover the amount owed', async () => {
    const record = await waitingRecord();

    const after = await recordPayment(
      testDb.db,
      adminA,
      record.id,
      payment({
        amount: 800000,
        source: 'bank_transfer',
        note: 'Invoice 1201',
      }),
    );

    expect(after).toMatchObject({
      amountOwed: 0,
      paymentStatus: 'paid_in_full',
    });
  });

  it('should refuse a payment date in the future', async () => {
    // Asia/Ho_Chi_Minh is UTC+7: 2026-12-10 12:00 local is 05:00 UTC.
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-12-10T05:00:00Z'),
    });
    const record = await waitingRecord();

    await expect(
      recordPayment(
        testDb.db,
        adminA,
        record.id,
        payment({ paidOn: '2026-12-11' }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('should refuse a payment on a cancelled record', async () => {
    const record = await waitingRecord();
    await cancelPurchaseRecord(testDb.db, adminA, record.id);

    await expect(
      recordPayment(testDb.db, adminA, record.id, payment()),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse a payment from a User who is not an Admin', async () => {
    const record = await waitingRecord();

    await expect(
      recordPayment(testDb.db, userC, record.id, payment()),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('should not reach a record of another Business', async () => {
    const record = await waitingRecord();

    await expect(
      recordPayment(testDb.db, adminB, record.id, payment()),
    ).rejects.toBeInstanceOf(PurchaseRecordError);
  });

  it('should write a change-log row for the payment', async () => {
    const record = await waitingRecord();
    await recordPayment(testDb.db, adminA, record.id, payment());

    const rows = await asSuperuser(() =>
      testDb.db
        .select()
        .from(dataChangeLog)
        .where(eq(dataChangeLog.action, 'purchase_payment.recorded')),
    );
    expect(rows).toEqual([
      expect.objectContaining({
        recordType: 'purchase_record',
        recordId: record.id,
      }),
    ]);
  });
});

describe('payments across Businesses', () => {
  it('should not let another Business cancel a payment', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());

    await expect(
      cancelPayment(testDb.db, adminB, record.id, paid.payments[0].id, {
        reason: 'Not mine',
      }),
    ).rejects.toMatchObject({ status: 404 });

    const rows = await asSuperuser(() =>
      testDb.db
        .select({ cancelledAt: purchasePayment.cancelledAt })
        .from(purchasePayment),
    );
    expect(rows).toEqual([{ cancelledAt: null }]);
  });

  it('should not show another Business its records or payments', async () => {
    const record = await waitingRecord();
    await recordPayment(testDb.db, adminA, record.id, payment());

    const page = await listPurchaseRecords(testDb.db, adminB);

    expect(page.records).toHaveLength(0);
  });
});

describe('cancelPayment', () => {
  it('should cancel a payment with a reason, keep it, and owe the amount again', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());
    const paymentId = paid.payments[0].id;

    const after = await cancelPayment(testDb.db, adminA, record.id, paymentId, {
      reason: 'Wrong amount',
    });

    expect(after).toMatchObject({
      amountOwed: 800000,
      paymentStatus: 'partly_paid',
    });
    expect(after.payments).toEqual([
      expect.objectContaining({ id: paymentId, cancelReason: 'Wrong amount' }),
    ]);
    expect(after.payments[0].cancelledAt).not.toBeNull();
  });

  it('should never delete a cancelled payment', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());
    await cancelPayment(testDb.db, adminA, record.id, paid.payments[0].id, {
      reason: 'Wrong amount',
    });

    const rows = await asSuperuser(() =>
      testDb.db.select().from(purchasePayment),
    );
    expect(rows).toHaveLength(1);
  });

  it('should refuse to cancel a payment twice', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());
    const paymentId = paid.payments[0].id;
    await cancelPayment(testDb.db, adminA, record.id, paymentId, {
      reason: 'Wrong amount',
    });

    await expect(
      cancelPayment(testDb.db, adminA, record.id, paymentId, {
        reason: 'Again',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse to cancel a payment on a cancelled record', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());
    await cancelPurchaseRecord(testDb.db, adminA, record.id);

    await expect(
      cancelPayment(testDb.db, adminA, record.id, paid.payments[0].id, {
        reason: 'Wrong',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse to cancel a payment from a User who is not an Admin', async () => {
    const record = await waitingRecord();
    const paid = await recordPayment(testDb.db, adminA, record.id, payment());

    await expect(
      cancelPayment(testDb.db, userC, record.id, paid.payments[0].id, {
        reason: 'Wrong',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('payment table grants', () => {
  it('should give the app role no permission to delete a payment', async () => {
    const record = await waitingRecord();
    await recordPayment(testDb.db, adminA, record.id, payment());

    await expect(
      testDb.client.exec('delete from purchase_payment'),
    ).rejects.toThrow(/permission denied/);
  });
});
