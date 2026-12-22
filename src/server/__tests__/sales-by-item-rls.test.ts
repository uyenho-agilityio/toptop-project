// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { orderLine, salesOrder, shop } from '../database/tables';
import { loadSalesByItem } from '../sales-by-item';

// Row-level security for the Platforms tab read (T-50, spec Q-FND-2, Q-SEC-1).
// A Business sees only its own orders, shops and item figures, even with a wide period.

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
      quantity: 1,
      unitPrice: 100_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-b',
      salesOrderId: orderB.id,
      lineNo: 1,
      sku: 'B-SKU',
      quantity: 1,
      unitPrice: 900_000,
      sourceCode: 'import_file',
    },
  ]);
  await testDb.actAsApp();
});

describe('sales by item row-level security', () => {
  it('should return only the own Business orders from the sales table', async () => {
    const rows = await withBusiness(testDb.db, scopeA, ({ tx }) =>
      tx.select().from(salesOrder),
    );

    expect(rows.map(row => row.platformOrderId)).toEqual(['A-ORDER']);
  });

  it('should count only the own Business in the item read', async () => {
    const page = await loadSalesByItem(testDb.db, scopeA, range, {});

    // Business A sees its own line only (100,000); Business B's 900,000 line stays hidden.
    expect(page.items.map(row => row.revenue)).toEqual([100_000]);
    expect(page.items.map(row => row.itemName)).toEqual(['Chưa liên kết']);
  });

  it('should refuse to insert a sales order for another Business', async () => {
    await expect(
      withBusiness(testDb.db, scopeA, ({ tx }) =>
        tx.insert(salesOrder).values({
          businessId: 'biz-b',
          shopId: '00000000-0000-4000-8000-0000000000b2',
          platformOrderId: 'X-ORDER',
          orderTime: new Date('2026-11-12T10:00:00+07:00'),
          status: 'completed',
          outcome: 'valid',
          sourceCode: 'import_file',
        }),
      ),
    ).rejects.toThrow();
  });
});
