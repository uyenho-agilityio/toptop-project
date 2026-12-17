// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';
import { loadOrderDetail } from '../order-detail';

// The order detail (T-55) reads one order with its lines, scoped to its Business. Every file
// order is organic, a hand-entered one has no source, and the channel comes from the file's
// Order Channel (design.md, "Source rule 2026-12-17"). Expected values are worked out by
// hand. Fake data only.

let testDb: TestDb;
const scopeA = { businessId: 'biz-a', userId: 'user-a' };

const shopNameOf = async (businessId: string) =>
  (await testDb.db.select().from(shop)).find(s => s.businessId === businessId)!;

const insertOrder = async (
  businessId: string,
  values: Partial<typeof salesOrder.$inferInsert> & {
    platformOrderId: string;
  },
) => {
  const shopRow = await shopNameOf(businessId);
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId,
      shopId: shopRow.id,
      orderTime: new Date('2026-12-01T02:00:00Z'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'import_file',
      ...values,
    })
    .returning();
  return row;
};

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate sales_order, order_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
});

describe('loadOrderDetail', () => {
  it('should return the full order, its cancel reason and its lines', async () => {
    const order = await insertOrder('biz-a', {
      platformOrderId: 'FAKE-DET-1',
      status: 'cancelled',
      outcome: 'buyer_cancel',
      substatus: 'Đã hủy',
      cancelReturnType: 'Cancel',
      cancelledBy: 'User',
      cancelReason: 'Không còn nhu cầu',
      recipientProvince: 'Hà Nội',
      paymentMethod: 'cod',
      creatorHandle: null,
      orderChannel: 'LIVE',
    });
    await testDb.db.insert(orderLine).values([
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 1,
        sku: 'FAKE-SKU-1',
        productName: 'Áo mẫu',
        quantity: 2,
        unitPrice: 100000,
        discount: 10000,
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        salesOrderId: order.id,
        lineNo: 2,
        sku: 'FAKE-SKU-2',
        productName: 'Mũ mẫu',
        quantity: 1,
        unitPrice: 50000,
        discount: 0,
        sourceCode: 'import_file',
      },
    ]);

    const detail = await loadOrderDetail(testDb.db, scopeA, order.id);

    expect(detail).not.toBeNull();
    expect(detail?.platformOrderId).toBe('FAKE-DET-1');
    expect(detail?.status).toBe('cancelled');
    expect(detail?.outcome).toBe('buyer_cancel');
    expect(detail?.substatus).toBe('Đã hủy');
    expect(detail?.cancelReturnType).toBe('Cancel');
    expect(detail?.cancelledBy).toBe('User');
    expect(detail?.cancelReason).toBe('Không còn nhu cầu');
    expect(detail?.recipientProvince).toBe('Hà Nội');
    expect(detail?.paymentMethod).toBe('cod');
    expect(detail?.shopName).toBe((await shopNameOf('biz-a')).name);
    expect(detail?.source).toBe('organic');
    expect(detail?.channel).toBe('live');
    expect(detail?.lines.map(line => line.value)).toEqual([190000, 50000]);
  });

  it('should return organic for a file order even when it carries a creator handle', async () => {
    const order = await insertOrder('biz-a', {
      platformOrderId: 'FAKE-DET-2',
      creatorHandle: 'nguoi_sang_tao',
    });

    const detail = await loadOrderDetail(testDb.db, scopeA, order.id);

    expect(detail?.source).toBe('organic');
  });

  it('should return no channel when the file order channel is not a known value', async () => {
    const order = await insertOrder('biz-a', {
      platformOrderId: 'FAKE-DET-5',
      orderChannel: 'Video',
    });

    const detail = await loadOrderDetail(testDb.db, scopeA, order.id);

    expect(detail?.channel).toBeNull();
  });

  it('should return no source for a hand-entered order', async () => {
    const order = await insertOrder('biz-a', {
      platformOrderId: 'FAKE-DET-3',
      sourceCode: 'manual_entry',
    });

    const detail = await loadOrderDetail(testDb.db, scopeA, order.id);

    expect(detail?.source).toBeNull();
  });

  it('should return null for an order of another Business', async () => {
    const order = await insertOrder('biz-b', {
      platformOrderId: 'FAKE-DET-4',
    });

    const detail = await loadOrderDetail(testDb.db, scopeA, order.id);

    expect(detail).toBeNull();
  });
});
