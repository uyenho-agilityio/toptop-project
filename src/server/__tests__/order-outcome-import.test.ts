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

// The order outcome written by an orders import (spec m4-sales.md, Q-OUT-1, Q-OUT-3,
// Q-OUT-6, and the update rule Q5 of the T-139 design). Fake data only.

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
  'Order ID': '9798584451',
  'Order Status': 'Đã hủy',
  'Cancelation/Return Type': 'Cancel',
  'Cancel By': 'User',
  'Cancel Reason': 'Không còn nhu cầu',
  'Shipped Time': '',
  'Payment Method': 'Thanh toán khi giao hàng',
  Province: 'FAKE PROVINCE',
  'SKU ID': '9000000201',
  Quantity: '1',
  'SKU Unit Original Price': '100000',
  'Created Time': '01/12/2026 09:00:00',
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

describe('importTiktokOrders: order outcome', () => {
  it('should store the outcome, cancel fields, province and payment method of a new order', async () => {
    await importText(csvOf([baseRow]));

    expect(await storedOrder('9798584451')).toMatchObject({
      outcome: 'buyer_cancel',
      substatus: null,
      cancelReturnType: 'Cancel',
      cancelledBy: 'User',
      cancelReason: 'Không còn nhu cầu',
      recipientProvince: 'FAKE PROVINCE',
      paymentMethod: 'cod',
    });
  });

  it('should recalculate the outcome when a later file changes the order', async () => {
    await importText(csvOf([baseRow]));

    await importText(
      csvOf([
        {
          ...baseRow,
          'Cancel By': 'System',
          'Cancel Reason': 'Giao gói hàng thất bại',
          'Shipped Time': '02/12/2026 10:00:00',
        },
      ]),
    );

    expect((await storedOrder('9798584451')).outcome).toBe('failed_delivery');
  });

  it('should make a hand-entered order an import record when a file updates it (Q-DUP-3)', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.insert(salesOrder).values({
        businessId: adminA.businessId,
        shopId: shopA,
        platformOrderId: '9798584452',
        orderTime: new Date('2026-12-01T02:00:00Z'),
        status: 'to_ship',
        sourceCode: 'manual_entry',
        outcome: 'valid',
      }),
    );

    await importText(csvOf([{ ...baseRow, 'Order ID': '9798584452' }]));

    expect(await storedOrder('9798584452')).toMatchObject({
      sourceCode: 'import_file',
      status: 'cancelled',
    });
  });

  it('should count the orders left unclassified in the import result', async () => {
    const result = await importText(
      csvOf([
        baseRow,
        {
          ...baseRow,
          'Order ID': '9798584452',
          'Cancel By': 'System',
          'Cancel Reason': 'Lý do chưa biết',
        },
        {
          ...baseRow,
          'Order ID': '9798584453',
          'Order Status': 'Đã hoàn tất',
          'Cancelation/Return Type': '',
          'Cancel By': '',
          'Cancel Reason': '',
          'Payment Method': 'VNPAY',
        },
      ]),
    );

    expect(result.unclassifiedOrders).toBe(1);
    expect((await storedOrder('9798584453')).outcome).toBe('valid');
    expect((await storedOrder('9798584453')).paymentMethod).toBe('prepaid');
  });
});
