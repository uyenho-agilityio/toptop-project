// @vitest-environment node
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
import {
  importTiktokIncome,
  previewTiktokIncomeImport,
} from '../import-income';
import { importTiktokUnsettled } from '../import-unsettled';
import { ImportError } from '../import-orders';

// The settlement (income) import (T-37, spec m2-import-entry, Q-IMP-3, Q-DUP-2). Every
// test runs as the app role, so RLS is in force. The fixture is fake.

const headers = [
  'ID đơn hàng/điều chỉnh',
  'Loại giao dịch',
  'Thời gian tạo đơn hàng',
  'Thời gian quyết toán đơn hàng',
  'Đơn vị tiền tệ',
  'Tổng số tiền quyết toán',
  'Tổng doanh thu',
  'Tổng phí',
];

const csvOf = (rows: string[][]) =>
  [headers.join(','), ...rows.map(row => row.join(','))].join('\n');

const FIRST = [
  '93001',
  'Đơn hàng',
  '2026/11/11',
  '2026/11/30',
  'VND',
  '362130',
  '450000',
  '-87870',
];
const SECOND = [
  '93002',
  'Đơn hàng',
  '2026/11/12',
  '2026/11/30',
  'VND',
  '-5000',
  '0',
  '-5000',
];

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let testDb: TestDb;
let shopA = '';

const importText = (text: string) =>
  importTiktokIncome(testDb.db, adminA, {
    shopId: shopA,
    confirmShop: true,
    fileName: 'income_fake.csv',
    fileSize: new TextEncoder().encode(text).length,
    sheet: 'Chi tiết đơn hàng',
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

describe('the period of a settlement file', () => {
  const periodRows = [
    ['93010', 'Đơn hàng', '2026/11/20', '2026/12/04', 'VND', '1000', '0', '0'],
    ['93011', 'Đơn hàng', '2026/11/21', '2026/11/28', 'VND', '2000', '0', '0'],
  ];

  it('should preview the first and last settled day, whatever their order', async () => {
    const preview = await previewTiktokIncomeImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'income_fake.csv',
      fileSize: 1,
      sheet: 'Chi tiết đơn hàng',
      text: csvOf(periodRows),
    });

    expect(preview.period).toEqual({ start: '2026-11-28', end: '2026-12-04' });
  });

  it('should store the same period on the batch', async () => {
    await importText(csvOf(periodRows));

    const [batch] = await rowsOf(tx =>
      tx
        .select({
          periodStart: importBatch.periodStart,
          periodEnd: importBatch.periodEnd,
        })
        .from(importBatch),
    );

    expect(batch).toEqual({
      periodStart: '2026-11-28',
      periodEnd: '2026-12-04',
    });
  });
});

describe('importTiktokIncome: writing a file', () => {
  it('should save each row as a settled line, with the batch of the income kind', async () => {
    const result = await importText(csvOf([FIRST, SECOND]));

    expect(result.counts).toEqual({
      total: 2,
      new: 2,
      updated: 0,
      unchanged: 0,
      notInFile: 0,
    });

    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      shopId: shopA,
      settlementId: null,
      settledDate: '2026-11-30',
      settlementStatus: 'settled',
      platformOrderId: '93001',
      netAmount: 362130,
      grossAmount: 450000,
      platformFee: -87870,
      importId: result.batchId,
    });

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch).toMatchObject({
      id: result.batchId,
      fileKind: 'tiktok_shop_income',
      totalRows: 2,
      newRows: 2,
      status: 'completed',
    });
  });

  it('should store a row that is already held as unchanged, and write nothing for it', async () => {
    await importText(csvOf([FIRST]));
    const again = await importText(csvOf([FIRST, SECOND]));

    expect(again.counts).toMatchObject({ new: 1, unchanged: 1 });
    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    expect(lines).toHaveLength(2);
  });
});

describe('importTiktokIncome: refusing a file', () => {
  it('should refuse two rows with the same order, settled date and amount, and write nothing', async () => {
    const error = await importText(csvOf([FIRST, FIRST])).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).status).toBe(422);
    expect(await rowsOf(tx => tx.select().from(settlementLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });

  it('should refuse a file that lacks a required column, and write nothing', async () => {
    const text = csvOf([FIRST]).replace('Tổng số tiền quyết toán', 'Khác');

    await expect(importText(text)).rejects.toThrow('missing a required column');
    expect(await rowsOf(tx => tx.select().from(settlementLine))).toEqual([]);
  });
});

describe('importTiktokIncome: unsettled lines of a settled order', () => {
  const unsettledText = [
    'Tuyên bố miễn trừ FAKE',
    'Thời gian tải xuống,2026-12-07 17:02:56',
    'Tổng số tiền giao dịch,1',
    '',
    [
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
    ].join(','),
    [
      'Đơn hàng',
      '93001',
      '2026/11/11',
      '360000',
      '2026/12/16',
      'Đã giao đơn hàng và đang chờ quyết toán',
      '9837585459',
      '1',
      '450000',
      '-90000',
    ].join(','),
  ].join('\n');

  it('should mark the unsettled lines of the order replaced, without deleting them', async () => {
    await importTiktokUnsettled(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'Onhold-unsettled-orders-fake.csv',
      fileSize: unsettledText.length,
      sheet: 'Đơn hàng chưa quyết toán và kho',
      text: unsettledText,
    });
    await importText(csvOf([FIRST]));

    const lines = await rowsOf(tx => tx.select().from(settlementLine));
    const statuses = lines.map(line => line.settlementStatus).sort();
    expect(statuses).toEqual(['replaced', 'settled']);
  });
});

describe('previewTiktokIncomeImport: the rows it would save', () => {
  it('should list each row as new, then as unchanged once it is saved', async () => {
    const input = {
      shopId: '',
      confirmShop: true,
      fileName: 'income_fake.csv',
      fileSize: 0,
      sheet: 'Chi tiết đơn hàng',
      text: csvOf([FIRST, SECOND]),
    };
    input.shopId = shopA;
    input.fileSize = new TextEncoder().encode(input.text).length;

    const before = await previewTiktokIncomeImport(testDb.db, adminA, input);
    expect(before.settlementRows).toEqual([
      {
        row: 2,
        platformOrderId: '93001',
        date: '2026-11-30',
        amount: 362130,
        change: 'new',
      },
      {
        row: 3,
        platformOrderId: '93002',
        date: '2026-11-30',
        amount: -5000,
        change: 'new',
      },
    ]);

    await importText(csvOf([FIRST, SECOND]));
    const after = await previewTiktokIncomeImport(testDb.db, adminA, input);
    expect(after.settlementRows.map(row => row.change)).toEqual([
      'unchanged',
      'unchanged',
    ]);
  });
});

describe('cross-Business refusal', () => {
  const adminB = { businessId: 'biz-b', userId: 'user-b' };
  const text = [
    'ID đơn hàng/điều chỉnh,Loại giao dịch,Thời gian quyết toán đơn hàng,Tổng số tiền quyết toán',
    '94001,Đơn hàng,2026/11/30,5050',
  ].join('\n');
  const input = () => ({
    shopId: shopA,
    confirmShop: true,
    fileName: 'income_fake.csv',
    fileSize: new TextEncoder().encode(text).length,
    sheet: 'Chi tiết đơn hàng',
    text,
  });

  it('should refuse a shop of another Business as not found, and write nothing', async () => {
    await expect(
      importTiktokIncome(testDb.db, adminB, input()),
    ).rejects.toMatchObject({ status: 404 });
    expect(await rowsOf(tx => tx.select().from(settlementLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });

  it('should refuse a preview of a shop of another Business as not found', async () => {
    await expect(
      previewTiktokIncomeImport(testDb.db, adminB, input()),
    ).rejects.toMatchObject({ status: 404 });
  });
});
