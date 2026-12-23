// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';
import { loadTopProducts } from '../top-products';

// Row-level security for the top-products lists (T-51, spec Q-FND-2, Q-SEC-1).
// A Business sees only its own orders, shops and SKU figures, even with a wide period.

let testDb: TestDb;

const scopeA = { businessId: 'biz-a', userId: 'user-a' };
const range = { from: '2026-01-01', to: '2026-12-31' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate sales_order, order_line, shop, organization, member_permission, invitation, rate_limit, member, session, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(shop).values([
    {
      id: '00000000-0000-4000-8000-0000000000b1',
      businessId: 'biz-a',
      name: 'Shop A',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
    {
      id: '00000000-0000-4000-8000-0000000000b2',
      businessId: 'biz-b',
      name: 'Shop B',
      platformCode: 'tiktok_shop',
      sourceCode: 'manual_entry',
    },
  ]);
  const [orderA, orderB] = await testDb.db
    .insert(salesOrder)
    .values([
      {
        businessId: 'biz-a',
        shopId: '00000000-0000-4000-8000-0000000000b1',
        platformOrderId: 'A-ORDER',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-b',
        shopId: '00000000-0000-4000-8000-0000000000b2',
        platformOrderId: 'B-ORDER',
        orderTime: new Date('2026-11-12T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        sourceCode: 'import_file',
      },
    ])
    .returning();
  await testDb.db.insert(orderLine).values([
    {
      businessId: 'biz-a',
      salesOrderId: orderA.id,
      lineNo: 1,
      sku: 'A-SKU',
      productName: 'Ao A',
      quantity: 1,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-b',
      salesOrderId: orderB.id,
      lineNo: 1,
      sku: 'B-SKU',
      productName: 'Ao B',
      quantity: 9,
      unitPrice: 900_000,
      sourceCode: 'import_file',
    },
  ]);
  await testDb.actAsApp();
});

describe('top products row-level security', () => {
  it('should refuse a scope for a Business the user does not belong to', async () => {
    const foreignScope = { businessId: 'biz-b', userId: 'user-a' };

    await expect(
      loadTopProducts(testDb.db, foreignScope, range, {}, 10),
    ).rejects.toThrow();
  });

  it('should count only the own Business in both rankings', async () => {
    const page = await loadTopProducts(testDb.db, scopeA, range, {}, 10);

    // Business B's SKU (9 units, 900,000) stays hidden from Business A. A-SKU has no listing,
    // so it is the unlinked row (design-t51.md round 7).
    expect(page.byRevenue.map(row => [row.itemName, row.revenue])).toEqual([
      ['Chưa liên kết', 100_000],
    ]);
    expect(page.byQuantity.map(row => [row.itemName, row.quantity])).toEqual([
      ['Chưa liên kết', 1],
    ]);
  });
});
