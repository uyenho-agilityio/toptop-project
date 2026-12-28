// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  member,
  memberPermission,
  orderLine,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import { loadCustomerCohort } from '../customer-cohort';

// Business isolation for the customer cohort read (T-150, spec Q-FND-2, Q-CUS-1).
// The same buyer key in two Businesses is two buyers: each Business sees only its own.

let testDb: TestDb;

const scopeA = { businessId: 'biz-a', userId: 'user-sales' };
const months = { from: '2026-01', to: '2026-06' };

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
      id: '00000000-0000-4000-8000-0000000000c1',
      businessId: 'biz-a',
      name: 'Shop A',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: '00000000-0000-4000-8000-0000000000c2',
      businessId: 'biz-b',
      name: 'Shop B',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
  ]);
  await testDb.db.insert(user).values({
    id: 'user-sales',
    name: 'Sales User',
    email: 'sales@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-sales',
    organizationId: 'biz-a',
    userId: 'user-sales',
    role: 'user',
  });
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
        shopId: '00000000-0000-4000-8000-0000000000c1',
        platformOrderId: 'A-ORDER',
        orderTime: new Date('2026-01-05T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'shared',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-b',
        shopId: '00000000-0000-4000-8000-0000000000c2',
        platformOrderId: 'B-ORDER-1',
        orderTime: new Date('2026-01-03T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'shared',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-b',
        shopId: '00000000-0000-4000-8000-0000000000c2',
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

describe('customer cohort row-level security', () => {
  it('should count only the own Business buyers in the cohort read', async () => {
    const page = await loadCustomerCohort(testDb.db, scopeA, months);
    const january = page.summary.byPlatform.tiktok_shop.find(
      row => row.month === '2026-01',
    );

    // Business A has one buyer; Business B's two buyers, including the same key, stay hidden.
    expect(january?.buyers).toBe(1);
  });

  it('should show an Admin of Business A only Business A buyers, as its own Admin', async () => {
    const page = await loadCustomerCohort(
      testDb.db,
      { businessId: 'biz-a', userId: 'user-a' },
      months,
    );
    const january = page.summary.byPlatform.tiktok_shop.find(
      row => row.month === '2026-01',
    );

    expect(january?.buyers).toBe(1);
  });

  it('should refuse the cohort read for a member of Business A asking for Business B', async () => {
    // user-sales is a member of Business A only; Business B's buyers must not be read.
    await expect(
      loadCustomerCohort(
        testDb.db,
        { businessId: 'biz-b', userId: 'user-sales' },
        months,
      ),
    ).rejects.toThrow('not a member of this Business');
  });

  it('should refuse the cohort read for an Admin of Business A asking for Business B', async () => {
    // user-a is the Admin of Business A only; an Admin does not reach another Business.
    await expect(
      loadCustomerCohort(
        testDb.db,
        { businessId: 'biz-b', userId: 'user-a' },
        months,
      ),
    ).rejects.toThrow('not a member of this Business');
  });

  it('should count no buyer of Business A when the shop filter is a Business B shop', async () => {
    // Business B's shop id, passed as the filter inside Business A's scope, matches no order of A.
    const page = await loadCustomerCohort(testDb.db, scopeA, months, {
      shop: '00000000-0000-4000-8000-0000000000c2',
    });
    const buyers =
      page.summary.byPlatform.tiktok_shop?.reduce(
        (total, row) => total + row.buyers,
        0,
      ) ?? 0;

    expect(buyers).toBe(0);
  });

  it('should refuse the cohort read for a User who is not a member of Business A', async () => {
    // user-b is an Admin of Business B only, so Business A's buyers must not be read.
    await expect(
      loadCustomerCohort(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-b' },
        months,
      ),
    ).rejects.toThrow('not a member of this Business');
  });

  it('should refuse to insert a sales order for another Business', async () => {
    await expect(
      withBusiness(testDb.db, scopeA, ({ tx }) =>
        tx.insert(salesOrder).values({
          businessId: 'biz-b',
          shopId: '00000000-0000-4000-8000-0000000000c2',
          platformOrderId: 'X-ORDER',
          orderTime: new Date('2026-01-12T10:00:00+07:00'),
          status: 'completed',
          outcome: 'valid',
          buyerKey: 'x',
          sourceCode: 'import_file',
        }),
      ),
    ).rejects.toThrow();
  });
});
