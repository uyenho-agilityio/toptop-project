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
import { CustomerRfmForbiddenError, loadCustomerRfm } from '../customer-rfm';

// Business isolation for the RFM and CLV read (T-151, spec Q-FND-2, Q-CUS-1, Q-CUS-7).
// The same buyer key in two Businesses is two buyers: each Business sees only its own.
// A member without the Sales permission gets no buyer figure at all.

let testDb: TestDb;

const scopeA = { businessId: 'biz-a', userId: 'user-sales' };
const period = { to: '2026-06-30' };
const SHOP_A = '00000000-0000-4000-8000-0000000000d1';
const SHOP_B = '00000000-0000-4000-8000-0000000000d2';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate member_permission, invitation, rate_limit, member, session, shop, organization, "user", sales_order, order_line cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(shop).values([
    {
      id: SHOP_A,
      businessId: 'biz-a',
      name: 'Shop A',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: SHOP_B,
      businessId: 'biz-b',
      name: 'Shop B',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
  ]);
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

  // Business A: one buyer. Business B: two buyers, one with the same key as A.
  const orders = await testDb.db
    .insert(salesOrder)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP_A,
        platformOrderId: 'A-ORDER',
        orderTime: new Date('2026-01-05T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'shared',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-b',
        shopId: SHOP_B,
        platformOrderId: 'B-ORDER-1',
        orderTime: new Date('2026-01-03T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'shared',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-b',
        shopId: SHOP_B,
        platformOrderId: 'B-ORDER-2',
        orderTime: new Date('2026-01-04T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'b-only',
        sourceCode: 'import_file',
      },
    ])
    .returning();
  await testDb.db.insert(orderLine).values(
    orders.map((order, index) => ({
      businessId: order.businessId,
      salesOrderId: order.id,
      lineNo: 1,
      sku: `FAKE-SKU-${index + 1}`,
      quantity: 1,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    })),
  );
  await testDb.actAsApp();
});

const tiktokBuyers = (page: Awaited<ReturnType<typeof loadCustomerRfm>>) =>
  page.rfm
    .filter(row => row.platform === 'tiktok_shop')
    .reduce((total, row) => total + row.buyers, 0);

describe('customer RFM row-level security', () => {
  it('should count only the own Business buyers in the RFM read', async () => {
    const page = await loadCustomerRfm(testDb.db, scopeA, period);
    // Business A has one buyer; Business B's two buyers, including the same key, stay hidden.
    expect(tiktokBuyers(page)).toBe(1);
  });

  it('should show an Admin of Business A only Business A buyers', async () => {
    const page = await loadCustomerRfm(
      testDb.db,
      { businessId: 'biz-a', userId: 'user-a' },
      period,
    );
    expect(tiktokBuyers(page)).toBe(1);
  });

  it('should refuse the RFM read for a member of Business A asking for Business B', async () => {
    await expect(
      loadCustomerRfm(
        testDb.db,
        { businessId: 'biz-b', userId: 'user-sales' },
        period,
      ),
    ).rejects.toThrow('not a member of this Business');
  });

  it('should count no buyer of Business A when the shop filter is a Business B shop', async () => {
    const page = await loadCustomerRfm(testDb.db, scopeA, period, {
      shop: SHOP_B,
    });
    expect(tiktokBuyers(page)).toBe(0);
  });

  it('should refuse the RFM and CLV figures to a member without the Sales permission', async () => {
    await expect(
      loadCustomerRfm(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-none' },
        period,
      ),
    ).rejects.toThrow(CustomerRfmForbiddenError);
  });
});
