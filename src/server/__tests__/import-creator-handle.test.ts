// @vitest-environment node
import { TEST_BUYER_KEY_SECRET } from '../database/__tests__/test-db';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { salesOrder, shop } from '../database/tables';
import { importTiktokOrders } from '../import-orders';

// The creator handle of an order is read from the file's Creator Handle column and kept
// on the order (T-55). An empty handle is stored as NULL. Fake data only.

const headers = readFileSync(
  resolve(
    process.cwd(),
    'src/server/__tests__/fixtures/tiktok-orders.fake.csv',
  ),
  'utf-8',
)
  .split(/\r?\n/)[0]
  .split(',')
  .map(header => header.trim());

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let testDb: TestDb;
let shopA = '';

const csvOf = (rows: Array<Record<string, string>>) =>
  [
    headers.join(','),
    'FAKE description row, skipped on import',
    ...rows.map(row => headers.map(header => row[header] ?? '').join(',')),
  ].join('\n');

const baseRow = {
  'Order ID': '9798584461',
  'Order Status': 'Đã hoàn tất',
  'Cancelation/Return Type': '',
  'Cancel By': '',
  'Cancel Reason': '',
  'Payment Method': 'VNPAY',
  Province: 'FAKE PROVINCE',
  'SKU ID': '9000000301',
  Quantity: '1',
  'SKU Unit Original Price': '100000',
  'Created Time': '01/12/2026 09:00:00',
  'Creator Handle': '',
};

const importText = (text: string) =>
  importTiktokOrders(
    testDb.db,
    adminA,
    {
      shopId: shopA,
      confirmShop: true,
      fileName: 'orders.csv',
      sheet: null,
      fileSize: new TextEncoder().encode(text).length,
      text,
    },
    TEST_BUYER_KEY_SECRET,
  );

const storedOrder = (platformOrderId: string) =>
  withBusiness(testDb.db, adminA, async ({ tx }) => {
    const [order] = await tx
      .select()
      .from(salesOrder)
      .where(
        and(
          eq(salesOrder.businessId, adminA.businessId),
          eq(salesOrder.platformOrderId, platformOrderId),
        ),
      );
    return order;
  });

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  await testDb.actAsApp();
});

describe('importTiktokOrders: creator handle', () => {
  it('should store the creator handle of a new order from the file', async () => {
    await importText(csvOf([{ ...baseRow, 'Creator Handle': 'FAKE_CREATOR' }]));

    expect((await storedOrder('9798584461')).creatorHandle).toBe(
      'FAKE_CREATOR',
    );
  });

  it('should store NULL when the file has an empty creator handle', async () => {
    await importText(csvOf([{ ...baseRow, 'Creator Handle': '   ' }]));

    expect((await storedOrder('9798584461')).creatorHandle).toBeNull();
  });

  it('should update the creator handle of a stored order when a later file carries one', async () => {
    await importText(csvOf([baseRow]));

    await importText(csvOf([{ ...baseRow, 'Creator Handle': 'FAKE_CREATOR' }]));

    expect((await storedOrder('9798584461')).creatorHandle).toBe(
      'FAKE_CREATOR',
    );
  });
});
