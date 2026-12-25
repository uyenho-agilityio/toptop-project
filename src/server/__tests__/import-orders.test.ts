// @vitest-environment node
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  dataChangeLog,
  importBatch,
  listing,
  member,
  orderLine,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import {
  importTiktokOrders,
  previewTiktokOrdersImport,
} from '../import-orders';
import { loadOrderDetail } from '../order-detail';

// The orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-IMP-10, Q-DUP-2). Every
// test runs as the app role, so RLS is in force, as in production. The fixture is fake.

const fixture = readFileSync(
  resolve(
    process.cwd(),
    'src/server/__tests__/fixtures/tiktok-orders.fake.csv',
  ),
  'utf-8',
);
const headers = fixture
  .split(/\r?\n/)[0]
  .split(',')
  .map(header => header.trim());

// The test secret of BUYER_KEY_SECRET (T-149, spec m4-customers Q-CUS-1).
const TEST_SECRET = 'test-buyer-key-secret-0123456789-abcdef';

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const memberC = { businessId: 'biz-a', userId: 'user-c' };

let testDb: TestDb;
let shopA = '';
let shopAInactive = '';

// A file of the given rows, with the header line, a description line and the data.
const csvOf = (rows: Array<Record<string, string>>) =>
  [
    headers.join(','),
    'FAKE description row, skipped on import',
    ...rows.map(row => headers.map(header => row[header] ?? '').join(',')),
  ].join('\n');

const baseRow = {
  'Order ID': '92001',
  'Order Status': 'Đã vận chuyển',
  'SKU ID': '9000000101',
  'Product Name': 'Fake B',
  Variation: '',
  Quantity: '2',
  'SKU Unit Original Price': '100000',
  'Created Time': '01/12/2026 09:00:00',
  Recipient: 'FAKE PERSON',
};

const importText = (scope: typeof adminA, shopId: string, text: string) =>
  importTiktokOrders(
    testDb.db,
    scope,
    {
      shopId,
      confirmShop: true,
      fileName: 'orders.csv',
      sheet: null,
      fileSize: new TextEncoder().encode(text).length,
      text,
    },
    TEST_SECRET,
  );

const rowsOf = <T>(
  run: (
    tx: Parameters<Parameters<typeof withBusiness>[2]>[0]['tx'],
  ) => Promise<T>,
  scope = adminA,
) => withBusiness(testDb.db, scope, ({ tx }) => run(tx));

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
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'Minh',
    email: 'minh@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  shopAInactive = shops.find(row => row.name === 'A Shopee')!.id;
  await testDb.client.exec(
    `update shop set status = 'inactive' where id = '${shopAInactive}';`,
  );
  await testDb.actAsApp();
});

describe('importTiktokOrders: the period of the file', () => {
  const periodRows = [
    { 'Order ID': '93001', 'Created Time': '28/12/2026 10:00:00' },
    { 'Order ID': '93002', 'Created Time': '03/12/2026 08:15:00' },
    { 'Order ID': '93003', 'Created Time': '31/12/2026 23:30:00' },
  ];

  it('should preview the first and last day of the rows, whatever their order', async () => {
    const preview = await previewTiktokOrdersImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'orders.csv',
      sheet: null,
      fileSize: 1,
      text: csvOf(periodRows.map(row => ({ ...baseRow, ...row }))),
    });

    expect(preview.period).toEqual({ start: '2026-12-03', end: '2026-12-31' });
  });

  it('should store the same period on the batch, with the day in Vietnam time', async () => {
    await importText(
      adminA,
      shopA,
      csvOf(periodRows.map(row => ({ ...baseRow, ...row }))),
    );

    const [batch] = await rowsOf(tx =>
      tx
        .select({
          periodStart: importBatch.periodStart,
          periodEnd: importBatch.periodEnd,
        })
        .from(importBatch),
    );

    expect(batch).toEqual({
      periodStart: '2026-12-03',
      periodEnd: '2026-12-31',
    });
  });
});

describe('importTiktokOrders: writing a file', () => {
  it('should save the orders and lines of the file, with the batch and its change-log entry', async () => {
    const result = await importText(adminA, shopA, fixture);

    expect(result.counts).toEqual({
      total: 3,
      new: 3,
      updated: 0,
      unchanged: 0,
      notInFile: 0,
    });

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch).toMatchObject({
      id: result.batchId,
      shopId: shopA,
      fileKind: 'tiktok_shop_orders',
      fileName: 'orders.csv',
      sheet: null,
      totalRows: 3,
      newRows: 3,
      status: 'completed',
      importedBy: 'user-a',
    });

    const orders = await rowsOf(tx => tx.select().from(salesOrder));
    expect(orders).toHaveLength(2);
    expect(orders.every(order => order.sourceCode === 'import_file')).toBe(
      true,
    );
    expect(orders.every(order => order.importId === result.batchId)).toBe(true);

    const lines = await rowsOf(tx => tx.select().from(orderLine));
    expect(lines).toHaveLength(3);
    expect(lines.every(line => line.importId === result.batchId)).toBe(true);

    const log = await rowsOf(tx => tx.select().from(dataChangeLog));
    expect(log).toEqual([
      expect.objectContaining({
        action: 'import.completed',
        recordType: 'import',
        recordId: result.batchId,
      }),
    ]);
  });

  it('should count every line unchanged when the same file is imported again', async () => {
    await importText(adminA, shopA, fixture);
    const again = await importText(adminA, shopA, fixture);

    expect(again.counts).toMatchObject({ new: 0, updated: 0, unchanged: 3 });
    const lines = await rowsOf(tx => tx.select().from(orderLine));
    expect(lines).toHaveLength(3);
  });

  it('should update a changed line in place and keep the lines the file no longer has', async () => {
    await importText(adminA, shopA, fixture);
    const changed = await importText(
      adminA,
      shopA,
      csvOf([
        {
          'Order ID': '91001',
          'Order Status': 'Đã vận chuyển',
          'SKU ID': '9000000001',
          'Product Name': 'Fake product A',
          Variation: 'Mặc định',
          Quantity: '5',
          'SKU Unit Original Price': '100000',
          'Created Time': '01/12/2026 09:00:00',
        },
      ]),
    );

    expect(changed.counts).toEqual({
      total: 1,
      new: 0,
      updated: 1,
      unchanged: 0,
      notInFile: 1,
    });
    const lines = await rowsOf(tx => tx.select().from(orderLine));
    expect(lines).toHaveLength(3);
    const first = lines.find(line => line.sku === '9000000001');
    expect(first).toMatchObject({
      quantity: 5,
      lineNo: 1,
      importId: changed.batchId,
    });
  });

  it('should add a new line to a stored order with the next line number', async () => {
    await importText(adminA, shopA, fixture);
    const extra = await importText(
      adminA,
      shopA,
      csvOf([
        {
          'Order ID': '91001',
          'Order Status': 'Đã vận chuyển',
          'SKU ID': '9000000007',
          Quantity: '1',
          'SKU Unit Original Price': '30000',
          'Created Time': '01/12/2026 09:00:00',
        },
      ]),
    );

    expect(extra.counts).toMatchObject({ new: 1, notInFile: 2 });
    const lines = await rowsOf(tx => tx.select().from(orderLine));
    const added = lines.find(line => line.sku === '9000000007');
    expect(added?.lineNo).toBe(3);
  });

  it('should store a keyed buyer hash and never the username', async () => {
    await importText(
      adminA,
      shopA,
      csvOf([{ ...baseRow, 'Buyer Username': 'buyer_fake_1' }]),
    );

    const [order] = await rowsOf(tx => tx.select().from(salesOrder));
    const expected = createHmac('sha256', TEST_SECRET)
      .update(JSON.stringify(['biz-a', 'tiktok_shop', 'buyer_fake_1']))
      .digest('hex');
    expect(order.buyerKey).toBe(expected);
    const lines = await rowsOf(tx => tx.select().from(orderLine));
    expect(JSON.stringify([order, lines])).not.toContain('buyer_fake_1');
  });

  it('should show no buyer key in the order detail', async () => {
    await importText(
      adminA,
      shopA,
      csvOf([{ ...baseRow, 'Buyer Username': 'buyer_fake_1' }]),
    );

    const [order] = await rowsOf(tx => tx.select().from(salesOrder));
    const detail = await loadOrderDetail(testDb.db, adminA, order.id);
    expect(JSON.stringify(detail)).not.toContain('buyerKey');
    expect(JSON.stringify(detail)).not.toContain(
      order.buyerKey ?? 'no-key-stored',
    );
  });

  it('should fill the buyer key of a stored order on re-import and change nothing else', async () => {
    const file = csvOf([{ ...baseRow, 'Buyer Username': 'buyer_fake_1' }]);
    await importText(adminA, shopA, file);
    // An order imported before the key existed: its key is empty.
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.update(salesOrder).set({ buyerKey: null }),
    );
    const [before] = await rowsOf(tx => tx.select().from(salesOrder));

    await importText(adminA, shopA, file);

    const [after] = await rowsOf(tx => tx.select().from(salesOrder));
    expect(after.buyerKey).toBe(
      createHmac('sha256', TEST_SECRET)
        .update(JSON.stringify(['biz-a', 'tiktok_shop', 'buyer_fake_1']))
        .digest('hex'),
    );
    // updatedAt moves with any write; every business field must stay as it was.
    const businessFields = (row: typeof after) => ({
      ...row,
      buyerKey: null,
      updatedAt: null,
    });
    expect(businessFields(after)).toEqual(businessFields(before));
  });

  it('should save no buyer column in a stored row', async () => {
    await importText(adminA, shopA, csvOf([{ ...baseRow, Quantity: '2' }]));

    const [line] = await rowsOf(tx => tx.select().from(orderLine));
    expect(line.raw).not.toHaveProperty('Recipient');
    expect(line.raw).toMatchObject({ 'Order ID': '92001' });
  });
});

describe('importTiktokOrders: platform products', () => {
  it('should record each new platform product as a pending listing', async () => {
    await importText(adminA, shopA, csvOf([baseRow]));

    const listings = await rowsOf(tx => tx.select().from(listing));
    expect(
      listings.map(row => [row.platformSkuId, row.name, row.status]),
    ).toEqual([['9000000101', 'Fake B', 'pending']]);
  });
});

describe('importTiktokOrders: refusing a file', () => {
  it('should refuse a file with a row problem and write nothing', async () => {
    await expect(
      importText(
        adminA,
        shopA,
        csvOf([{ ...baseRow, 'Order Status': 'Chờ xử lý' }]),
      ),
    ).rejects.toMatchObject({
      status: 422,
      problems: [{ row: 3, column: 'Order Status', reason: 'invalidStatus' }],
    });

    expect(await rowsOf(tx => tx.select().from(importBatch))).toHaveLength(0);
    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(0);
  });

  it('should measure the file itself, not the size the client declares', async () => {
    const oversized = `${fixture}${'x'.repeat(10 * 1024 * 1024)}`;

    await expect(
      importTiktokOrders(
        testDb.db,
        adminA,
        {
          shopId: shopA,
          confirmShop: true,
          fileName: 'orders.csv',
          sheet: null,
          fileSize: 1024,
          text: oversized,
        },
        TEST_SECRET,
      ),
    ).rejects.toMatchObject({
      status: 422,
      message: 'The file is larger than 10 MB',
    });
    expect(await rowsOf(tx => tx.select().from(importBatch))).toHaveLength(0);
  });

  it('should import an xlsx file as the CSV text of its sheet, and record the sheet on its batch', async () => {
    const result = await importTiktokOrders(
      testDb.db,
      adminA,
      {
        shopId: shopA,
        confirmShop: true,
        fileName: 'orders.xlsx',
        fileSize: 1,
        sheet: 'Orders',
        text: fixture,
      },
      TEST_SECRET,
    );

    expect(result.counts).toMatchObject({ new: 3 });
    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch.sheet).toBe('Orders');
  });

  it('should refuse an xlsx file that comes without a sheet', async () => {
    await expect(
      importTiktokOrders(
        testDb.db,
        adminA,
        {
          shopId: shopA,
          confirmShop: true,
          fileName: 'orders.xlsx',
          fileSize: 1,
          sheet: null,
          text: fixture,
        },
        TEST_SECRET,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('should store the measured size of the file on its batch, whatever size the client declared', async () => {
    const result = await importTiktokOrders(
      testDb.db,
      adminA,
      {
        shopId: shopA,
        confirmShop: true,
        fileName: 'orders.csv',
        sheet: null,
        fileSize: 1,
        text: fixture,
      },
      TEST_SECRET,
    );

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch.id).toBe(result.batchId);
    expect(batch.fileSize).toBe(new TextEncoder().encode(fixture).length);
  });

  it('should refuse a file that is neither CSV nor Excel', async () => {
    await expect(
      importTiktokOrders(
        testDb.db,
        adminA,
        {
          shopId: shopA,
          confirmShop: true,
          fileName: 'orders.xls',
          fileSize: 10,
          sheet: null,
          text: fixture,
        },
        TEST_SECRET,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('should refuse a file without the required columns', async () => {
    await expect(
      importText(adminA, shopA, 'Order ID,Quantity\n91,2'),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('should refuse a shop that is inactive', async () => {
    await expect(
      importText(adminA, shopAInactive, fixture),
    ).rejects.toMatchObject({ status: 422, message: 'This shop is inactive' });
  });

  it('should refuse a user who is not an Admin', async () => {
    await expect(importText(memberC, shopA, fixture)).rejects.toMatchObject({
      status: 403,
    });
    expect(await rowsOf(tx => tx.select().from(importBatch))).toHaveLength(0);
  });

  it('should refuse a shop of another Business as not found', async () => {
    await expect(importText(adminB, shopA, fixture)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('previewTiktokOrdersImport', () => {
  const previewText = (text: string, shopId = shopA) =>
    previewTiktokOrdersImport(testDb.db, adminA, {
      shopId,
      confirmShop: true,
      fileName: 'orders.csv',
      sheet: null,
      fileSize: new TextEncoder().encode(text).length,
      text,
    });

  it('should report the counts and the first rows the import would save, and write nothing', async () => {
    const preview = await previewText(fixture);

    expect(preview.counts).toEqual({
      total: 3,
      new: 3,
      updated: 0,
      unchanged: 0,
      notInFile: 0,
    });
    expect(preview.rows.map(row => [row.row, row.change])).toEqual([
      [3, 'new'],
      [4, 'new'],
      [5, 'new'],
    ]);
    expect(preview.rows[0]).toMatchObject({
      platformOrderId: '91001',
      sku: '9000000001',
    });
    expect(await rowsOf(tx => tx.select().from(importBatch))).toHaveLength(0);
    expect(await rowsOf(tx => tx.select().from(salesOrder))).toHaveLength(0);
  });

  it('should show a stored line that the file changes as updated', async () => {
    await importText(adminA, shopA, fixture);
    const preview = await previewText(
      csvOf([
        {
          'Order ID': '91001',
          'Order Status': 'Đã vận chuyển',
          'SKU ID': '9000000001',
          'Product Name': 'Fake product A',
          Variation: 'Mặc định',
          Quantity: '5',
          'SKU Unit Original Price': '100000',
          'Created Time': '01/12/2026 09:00:00',
        },
      ]),
    );

    expect(preview.counts).toMatchObject({ updated: 1, notInFile: 1 });
    expect(preview.rows).toEqual([
      expect.objectContaining({ row: 3, change: 'updated' }),
    ]);
  });

  it('should show the stored and the new values of an updated line side by side', async () => {
    await importText(adminA, shopA, fixture);
    const preview = await previewText(
      csvOf([
        {
          'Order ID': '91001',
          'Order Status': 'Đã vận chuyển',
          'SKU ID': '9000000001',
          'Product Name': 'Fake product A',
          Variation: 'Mặc định',
          Quantity: '5',
          'SKU Unit Original Price': '100000',
          'Created Time': '01/12/2026 09:00:00',
        },
      ]),
    );

    expect(preview.rows[0]).toMatchObject({
      row: 3,
      change: 'updated',
      before: { fields: { quantity: 2 } },
      after: { fields: { quantity: 5 } },
    });
  });

  it('should refuse a file with a row problem, as the import does', async () => {
    await expect(
      previewText(csvOf([{ ...baseRow, 'Order Status': 'Chờ xử lý' }])),
    ).rejects.toMatchObject({
      status: 422,
      problems: [{ row: 3, column: 'Order Status', reason: 'invalidStatus' }],
    });
  });

  it('should show at most 20 rows, while the counts cover every row', async () => {
    const many = csvOf(
      Array.from({ length: 25 }, (_, index) => ({
        ...baseRow,
        'Order ID': `93${String(index).padStart(3, '0')}`,
      })),
    );

    const preview = await previewText(many);

    expect(preview.counts.total).toBe(25);
    expect(preview.rows).toHaveLength(20);
  });
});
