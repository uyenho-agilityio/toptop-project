// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  member,
  memberPermission,
  orderLine,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import {
  loadOrderDetailForScope,
  OrderDetailForbiddenError,
} from '../order-detail-api';

// The order detail needs the Sales module (spec Q-AUTH-9, the same check as the order list,
// T-54). Proven here with two members of one Business: one with a Sales grant, one without.

let testDb: TestDb;
let orderId: string;

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, sales_order, order_line, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-sales', name: 'Sales User', email: 'sales@example.com' },
    { id: 'user-none', name: 'No Grant', email: 'none@example.com' },
  ]);
  await testDb.db.insert(member).values([
    {
      id: 'member-sales',
      organizationId: 'biz-a',
      userId: 'user-sales',
      role: 'user',
    },
    {
      id: 'member-none',
      organizationId: 'biz-a',
      userId: 'user-none',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-sales',
    moduleCode: 'sales',
    levelCode: 'view',
  });

  const shopA = (await testDb.db.select().from(shop)).find(
    s => s.businessId === 'biz-a',
  )!;
  const [order] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: shopA.id,
      platformOrderId: 'FAKE-API-1',
      orderTime: new Date('2026-12-01T02:00:00Z'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'import_file',
    })
    .returning({ id: salesOrder.id });
  orderId = order.id;
  await testDb.db.insert(orderLine).values({
    businessId: 'biz-a',
    salesOrderId: orderId,
    lineNo: 1,
    sku: 'FAKE-SKU-API',
    quantity: 1,
    unitPrice: 100000,
    discount: 0,
    sourceCode: 'import_file',
  });
});

describe('loadOrderDetailForScope', () => {
  it('should return the order for a User who has the Sales grant', async () => {
    const detail = await loadOrderDetailForScope(
      testDb.db,
      { businessId: 'biz-a', userId: 'user-sales' },
      orderId,
    );
    expect(detail).toMatchObject({
      orderId,
      platformOrderId: 'FAKE-API-1',
      outcome: 'valid',
    });
  });

  it('should refuse a User without the Sales grant with OrderDetailForbiddenError', async () => {
    await expect(
      loadOrderDetailForScope(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-none' },
        orderId,
      ),
    ).rejects.toBeInstanceOf(OrderDetailForbiddenError);
  });
});
