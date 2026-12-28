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
import { loadKeyedOrderRows } from '../customer-orders';

// The keyed-order read shared by the customer cohort and RFM (T-151 design, spec m4-customers).
// Fake data only. Values are worked out by hand: quantity x unit price - discount, per line.

const SHOP = '00000000-0000-4000-8000-0000000000e1';
const scope = { businessId: 'biz-a', userId: 'user-sales' };

let testDb: TestDb;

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
  await testDb.db.insert(shop).values({
    id: SHOP,
    businessId: 'biz-a',
    name: 'Shop A',
    platformCode: 'tiktok_shop',
    sourceCode: 'manual_entry',
  });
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

  const [valid, cancelled, unkeyed] = await testDb.db
    .insert(salesOrder)
    .values([
      {
        businessId: 'biz-a',
        shopId: SHOP,
        platformOrderId: 'E-1',
        orderTime: new Date('2026-01-05T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: 'k1',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP,
        platformOrderId: 'E-2',
        orderTime: new Date('2026-01-06T10:00:00+07:00'),
        status: 'cancelled',
        outcome: 'buyer_cancel',
        buyerKey: 'k2',
        sourceCode: 'import_file',
      },
      {
        businessId: 'biz-a',
        shopId: SHOP,
        platformOrderId: 'E-3',
        orderTime: new Date('2026-01-07T10:00:00+07:00'),
        status: 'completed',
        outcome: 'valid',
        buyerKey: null,
        sourceCode: 'import_file',
      },
    ])
    .returning();
  await testDb.db.insert(orderLine).values([
    {
      businessId: 'biz-a',
      salesOrderId: valid.id,
      lineNo: 2,
      sku: 'FAKE-SKU-B',
      quantity: 1,
      unitPrice: 50_000,
      discount: 0,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: valid.id,
      lineNo: 1,
      sku: 'FAKE-SKU-A',
      quantity: 2,
      unitPrice: 100_000,
      discount: 10_000,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: cancelled.id,
      lineNo: 1,
      sku: 'FAKE-SKU-C',
      quantity: 1,
      unitPrice: 100_000,
      discount: 0,
      sourceCode: 'import_file',
    },
    {
      businessId: 'biz-a',
      salesOrderId: unkeyed.id,
      lineNo: 1,
      sku: 'FAKE-SKU-D',
      quantity: 1,
      unitPrice: 100_000,
      discount: 0,
      sourceCode: 'import_file',
    },
  ]);
  await testDb.actAsApp();
});

describe('loadKeyedOrderRows', () => {
  it('should return only keyed orders, with the value and the first SKU of each', async () => {
    const rows = await loadKeyedOrderRows(testDb.db, scope);
    expect(rows.map(row => row.buyerKey).sort()).toEqual(['k1', 'k2']);
    const k1 = rows.find(row => row.buyerKey === 'k1');
    // Line 1: 2 x 100,000 - 10,000 = 190,000. Line 2: 1 x 50,000. Order value 240,000.
    expect(k1).toMatchObject({
      outcome: 'valid',
      value: 240_000,
      firstSku: 'FAKE-SKU-A',
      platformCode: 'tiktok_shop',
      shopId: SHOP,
    });
  });

  it('should keep the outcome of cancelled orders so each reader can choose', async () => {
    const rows = await loadKeyedOrderRows(testDb.db, scope);
    const k2 = rows.find(row => row.buyerKey === 'k2');
    expect(k2).toMatchObject({
      outcome: 'buyer_cancel',
      value: 100_000,
      firstSku: 'FAKE-SKU-C',
    });
  });
});
