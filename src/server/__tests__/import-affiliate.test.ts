// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  affiliateLine,
  importBatch,
  member,
  shop,
  user,
} from '../database/tables';
import {
  importTiktokAffiliate,
  previewTiktokAffiliateImport,
} from '../import-affiliate';
import { ImportError } from '../import-orders';

// The affiliate orders import (T-37, spec m2-import-entry, Q-IMP-3, Q-DUP-1). Every
// test runs as the app role, so RLS is in force. The fixture is fake.

const header = [
  'ID đơn hàng',
  'ID SKU',
  'Tên sản phẩm',
  'Tên SKU',
  'Trạng thái đơn hàng',
  'Tên người dùng nhà sáng tạo',
  'Số tiền thanh toán',
  'Thanh toán hoa hồng tiêu chuẩn ước tính',
  'Thanh toán hoa hồng tiêu chuẩn thực tế',
  'Thanh toán hoa hồng Quảng cáo cửa hàng ước tính',
  'Thanh toán hoa hồng Quảng cáo cửa hàng thực tế',
  'Thời gian thanh toán',
];

const csvOf = (rows: string[][]) =>
  [header.join(','), ...rows.map(row => row.join(','))].join('\n');

const FIRST = [
  'FAKE-5001',
  'FAKE-SKU-1',
  'FAKE product',
  'FAKE variation',
  'Đã quyết toán',
  'fake_creator',
  '2808750',
  '84263',
  '84263',
  '',
  '',
  '20/11/2026 22:13:04',
];
const SECOND = ['FAKE-5001', 'FAKE-SKU-2', ...FIRST.slice(2)];

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let testDb: TestDb;
let shopA = '';

const importText = (text: string) =>
  importTiktokAffiliate(testDb.db, adminA, {
    shopId: shopA,
    confirmShop: true,
    fileName: 'affiliate_orders_fake.csv',
    fileSize: new TextEncoder().encode(text).length,
    sheet: 'Sheet1',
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
    truncate affiliate_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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

describe('importTiktokAffiliate: writing a file', () => {
  it('should save each row as a commission line keyed by order and SKU, with the batch', async () => {
    const result = await importText(csvOf([FIRST, SECOND]));

    expect(result.counts).toMatchObject({ total: 2, new: 2, updated: 0 });

    const lines = await rowsOf(tx => tx.select().from(affiliateLine));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      platformOrderId: 'FAKE-5001',
      skuId: 'FAKE-SKU-1',
      orderStatus: 'Đã quyết toán',
      creatorName: 'fake_creator',
      paidAmount: 2808750,
      commissionEstimate: 84263,
      commissionActual: 84263,
      shopAdCommissionActual: null,
      paidDate: '2026-11-20',
      importId: result.batchId,
    });

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch).toMatchObject({
      fileKind: 'tiktok_shop_affiliate',
      totalRows: 2,
      newRows: 2,
    });
  });

  it('should update a line whose actual commission changed, and count the rest as unchanged', async () => {
    await importText(csvOf([FIRST]));
    const changed = [...FIRST.slice(0, 8), '90000', ...FIRST.slice(9)];
    const again = await importText(csvOf([changed]));

    expect(again.counts).toMatchObject({ new: 0, updated: 1, unchanged: 0 });
    const lines = await rowsOf(tx => tx.select().from(affiliateLine));
    expect(lines).toHaveLength(1);
    expect(lines[0].commissionActual).toBe(90000);
  });

  it('should count an unchanged file as unchanged and write no new line', async () => {
    await importText(csvOf([FIRST]));
    const again = await importText(csvOf([FIRST]));

    expect(again.counts).toMatchObject({ new: 0, updated: 0, unchanged: 1 });
    expect(await rowsOf(tx => tx.select().from(affiliateLine))).toHaveLength(1);
  });
});

describe('previewTiktokAffiliateImport', () => {
  it('should list the rows with their paid day and commission, and write nothing', async () => {
    const preview = await previewTiktokAffiliateImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'affiliate_orders_fake.csv',
      fileSize: 10,
      sheet: 'Sheet1',
      text: csvOf([FIRST]),
    });

    expect(preview.counts).toMatchObject({ total: 1, new: 1 });
    expect(preview.settlementRows).toEqual([
      {
        row: 2,
        platformOrderId: 'FAKE-5001',
        date: '2026-11-20',
        amount: 84263,
        change: 'new',
      },
    ]);
    expect(await rowsOf(tx => tx.select().from(affiliateLine))).toEqual([]);
  });
});

describe('importTiktokAffiliate: refusing a file', () => {
  it('should refuse two rows of the same order and SKU, and write nothing', async () => {
    const error = await importText(csvOf([FIRST, FIRST])).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).status).toBe(422);
    expect(await rowsOf(tx => tx.select().from(affiliateLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });
});

describe('cross-Business refusal', () => {
  const adminB = { businessId: 'biz-b', userId: 'user-b' };
  const input = () => ({
    shopId: shopA,
    confirmShop: true,
    fileName: 'affiliate_orders_fake.csv',
    fileSize: 10,
    sheet: 'Sheet1',
    text: csvOf([FIRST]),
  });

  it('should refuse a shop of another Business as not found, and write nothing', async () => {
    await expect(
      importTiktokAffiliate(testDb.db, adminB, input()),
    ).rejects.toMatchObject({ status: 404 });
    expect(await rowsOf(tx => tx.select().from(affiliateLine))).toEqual([]);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });

  it('should refuse a preview of a shop of another Business as not found', async () => {
    await expect(
      previewTiktokAffiliateImport(testDb.db, adminB, input()),
    ).rejects.toMatchObject({ status: 404 });
  });
});
