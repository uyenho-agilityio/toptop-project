// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  importBatch,
  member,
  settlementLine,
  shop,
  user,
} from '../database/tables';
import { importTiktokIncome } from '../import-income';
import {
  importTiktokUnsettled,
  previewTiktokUnsettledImport,
} from '../import-unsettled';
import { ImportError } from '../import-orders';

// The unsettled-orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-DUP-2). Every
// test runs as the app role, so RLS is in force. The fixture is fake. Rows 1-4 are the
// file's own lines above the header (row 5); data starts on row 6.

const header = [
  'Loại giao dịch',
  'ID đơn hàng/điều chỉnh',
  'Ngày tạo giao dịch',
  'Số tiền quyết toán ước tính',
  'Thời gian quyết toán dự kiến',
  'Lý do chưa quyết toán',
  'ID SKU',
  'Số lượng',
  'Tổng doanh thu',
  'Tổng phí',
];

const preamble = [
  'Tuyên bố miễn trừ FAKE',
  'Thời gian tải xuống,2026-12-07 17:02:56',
  'Tổng số tiền giao dịch,2',
  '',
];

const csvOf = (rows: string[][]) =>
  [...preamble, header.join(','), ...rows.map(row => row.join(','))].join('\n');

const FIRST = [
  'Đơn hàng',
  '94001',
  '2026/11/28',
  '5050',
  '2026/12/16',
  'Đã giao đơn hàng và đang chờ quyết toán',
  '9837585451',
  '1',
  '10000',
  '-4950',
];
const SECOND = [
  ...FIRST.slice(0, 1),
  '94002',
  ...FIRST.slice(2, 6),
  '9837585452',
  ...FIRST.slice(7),
];

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let testDb: TestDb;
let shopA = '';

const importText = (text: string) =>
  importTiktokUnsettled(testDb.db, adminA, {
    shopId: shopA,
    confirmShop: true,
    fileName: 'Onhold-unsettled-orders-fake.csv',
    fileSize: new TextEncoder().encode(text).length,
    sheet: 'Đơn hàng chưa quyết toán và kho',
    text,
  });

const rowsOf = <T>(
  run: (
    tx: Parameters<Parameters<typeof withBusiness>[2]>[0]['tx'],
  ) => Promise<T>,
) => withBusiness(testDb.db, adminA, ({ tx }) => run(tx));

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate settlement_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  await testDb.actAsApp();
});

describe('importTiktokUnsettled: writing a file', () => {
  it('should save each row as an unsettled line keyed by order and SKU, with the batch', async () => {
    const result = await importText(csvOf([FIRST, SECOND]));

    expect(result.counts).toMatchObject({ total: 2, new: 2, updated: 0 });

    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      settlementId: null,
      settledDate: null,
      settlementStatus: 'unsettled',
      expectedSettleDate: '2026-12-16',
      platformOrderId: '94001',
      lineReference: '9837585451',
      netAmount: 5050,
      importId: result.batchId,
    });

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch).toMatchObject({
      fileKind: 'tiktok_shop_unsettled',
      totalRows: 2,
      newRows: 2,
    });
  });

  it('should count every line unchanged when the same file is imported again, and add nothing', async () => {
    await importText(csvOf([FIRST, SECOND]));
    const again = await importText(csvOf([FIRST, SECOND]));

    expect(again.counts).toMatchObject({
      total: 2,
      new: 0,
      updated: 0,
      unchanged: 2,
    });
    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines).toHaveLength(2);
    const batches = await rowsOf(tx => tx.select().from(importBatch));
    expect(batches).toHaveLength(2);
  });

  it('should update a line whose estimate changed, and keep the others', async () => {
    await importText(csvOf([FIRST]));
    const changed = [...FIRST.slice(0, 3), '6000', ...FIRST.slice(4)];
    const again = await importText(csvOf([changed]));

    expect(again.counts).toMatchObject({ new: 0, updated: 1, unchanged: 0 });
    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines).toHaveLength(1);
    expect(lines[0].netAmount).toBe(6000);
  });
});

describe('importTiktokUnsettled: orders that already settled', () => {
  it('should not write an unsettled line for an order that is already settled', async () => {
    const settled = [
      'ID đơn hàng/điều chỉnh,Loại giao dịch,Thời gian quyết toán đơn hàng,Tổng số tiền quyết toán',
      '94001,Đơn hàng,2026/11/30,5050',
    ].join('\n');
    await importTiktokIncome(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'income_fake.csv',
      fileSize: settled.length,
      sheet: 'Chi tiết đơn hàng',
      text: settled,
    });

    const result = await importText(csvOf([FIRST]));

    expect(result.counts).toMatchObject({ total: 0, new: 0 });
    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines.map(line => line.settlementStatus)).toEqual(['settled']);
  });
});

describe('the period of an unsettled file', () => {
  const EARLY = [
    'Đơn hàng',
    '94002',
    '2026/11/29',
    '4000',
    '2026/12/02',
    'Đã giao đơn hàng và đang chờ quyết toán',
    '9837585452',
    '1',
    '8000',
    '-4000',
  ];
  // Settled by an income import below, so its line is not written, but its date is in the file.
  const SETTLED_EARLIER = [
    'Đơn hàng',
    '94003',
    '2026/11/25',
    '3000',
    '2026/12/01',
    'Đã giao đơn hàng và đang chờ quyết toán',
    '9837585453',
    '1',
    '6000',
    '-3000',
  ];

  it('should cover the lines of orders already settled, and the day order of the rows', async () => {
    await importTiktokIncome(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'income_fake.csv',
      fileSize: 1,
      sheet: 'Chi tiết đơn hàng',
      text: [
        'ID đơn hàng/điều chỉnh,Loại giao dịch,Thời gian quyết toán đơn hàng,Tổng số tiền quyết toán',
        '94003,Đơn hàng,2026/11/30,3000',
      ].join('\n'),
    });
    const text = csvOf([FIRST, EARLY, SETTLED_EARLIER]);

    const preview = await previewTiktokUnsettledImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'Onhold-unsettled-orders-fake.csv',
      fileSize: 1,
      sheet: 'Đơn hàng chưa quyết toán và kho',
      text,
    });
    expect(preview.period).toEqual({ start: '2026-12-01', end: '2026-12-16' });

    await importText(text);
    const [batch] = await rowsOf(tx =>
      tx
        .select({
          periodStart: importBatch.periodStart,
          periodEnd: importBatch.periodEnd,
        })
        .from(importBatch)
        .where(eq(importBatch.fileKind, 'tiktok_shop_unsettled')),
    );
    expect(batch).toEqual({
      periodStart: '2026-12-01',
      periodEnd: '2026-12-16',
    });
  });
});

describe('importTiktokUnsettled: refusing a file', () => {
  it('should refuse two rows of the same order and SKU, and write nothing', async () => {
    const error = await importText(csvOf([FIRST, FIRST])).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).status).toBe(422);
    expect(await rowsOf(tx => tx.select().from(settlementLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });
});

describe('cross-Business refusal', () => {
  const adminB = { businessId: 'biz-b', userId: 'user-b' };

  it('should refuse a shop of another Business as not found, and write nothing', async () => {
    await expect(
      importTiktokUnsettled(testDb.db, adminB, {
        shopId: shopA,
        confirmShop: true,
        fileName: 'Onhold-unsettled-orders-fake.csv',
        fileSize: 10,
        sheet: 'Đơn hàng chưa quyết toán và kho',
        text: csvOf([FIRST]),
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(await rowsOf(tx => tx.select().from(settlementLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });
});
