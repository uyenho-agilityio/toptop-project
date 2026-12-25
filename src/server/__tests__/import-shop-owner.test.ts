// @vitest-environment node
import { TEST_BUYER_KEY_SECRET } from '../database/__tests__/test-db';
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
  settlementLine,
  shop,
  user,
} from '../database/tables';
import { importTiktokAffiliate } from '../import-affiliate';
import {
  firstImportOfShop,
  shopConfirmationProblem,
} from '../import-shop-owner';
import { importTiktokIncome } from '../import-income';
import { ImportError, importTiktokOrders } from '../import-orders';

// Q-IMP-8 step 2: a platform order id already stored under another shop of the same
// Business means the file belongs to that shop, so the whole file is refused and the
// message names that shop (T-37, spec m2-import-entry). The fixture is fake.

const adminA = { businessId: 'biz-a', userId: 'user-a' };

let testDb: TestDb;
let shopA = '';
let shopShopee = '';

const affiliateHeader = [
  'ID đơn hàng',
  'ID SKU',
  'Trạng thái đơn hàng',
  'Thời gian thanh toán',
];
const affiliateText = (orderId: string) =>
  [
    affiliateHeader.join(','),
    `${orderId},9837585451,Đã quyết toán,20/11/2026 22:13:04`,
  ].join('\n');

const incomeText = (orderId: string) =>
  [
    'ID đơn hàng/điều chỉnh,Loại giao dịch,Thời gian quyết toán đơn hàng,Tổng số tiền quyết toán',
    `${orderId},Đơn hàng,2026/11/30,5050`,
  ].join('\n');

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
    truncate affiliate_line, settlement_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  shopShopee = shops.find(row => row.name === 'A Shopee')!.id;
  await testDb.actAsApp();
});

// Stores a line of the given order under the Shopee shop of Business A.
const storeOrderUnderShopee = async (orderId: string) => {
  await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx.insert(settlementLine).values({
      businessId: 'biz-a',
      shopId: shopShopee,
      settlementId: null,
      settledDate: '2026-11-30',
      settlementStatus: 'settled',
      platformOrderId: orderId,
      netAmount: 5050,
      sourceCode: 'import_file',
    }),
  );
};

describe('shop owner check (Q-IMP-8 step 2)', () => {
  it('should refuse an affiliate file whose order belongs to another shop, naming that shop', async () => {
    await storeOrderUnderShopee('97001');

    const error = await importTiktokAffiliate(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'affiliate_orders_fake.csv',
      fileSize: 10,
      sheet: 'Sheet1',
      text: affiliateText('97001'),
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).status).toBe(422);
    expect((error as ImportError).message).toContain('A Shopee');
    expect(await rowsOf(tx => tx.select().from(affiliateLine))).toEqual([]);
  });

  it('should refuse an income file whose order belongs to another shop, naming that shop', async () => {
    await storeOrderUnderShopee('97002');

    const error = await importTiktokIncome(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'income_fake.csv',
      fileSize: 10,
      sheet: 'Chi tiết đơn hàng',
      text: incomeText('97002'),
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).message).toContain('A Shopee');
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });

  it('should accept a file whose orders are new to every shop', async () => {
    await storeOrderUnderShopee('97003');

    const result = await importTiktokAffiliate(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'affiliate_orders_fake.csv',
      fileSize: 10,
      sheet: 'Sheet1',
      text: affiliateText('97004'),
    });

    expect(result.counts).toMatchObject({ new: 1 });
  });

  it('should refuse an orders file whose order belongs to another shop, naming that shop', async () => {
    await storeOrderUnderShopee('97005');
    const text = [
      'Order ID,Order Status,SKU ID,Quantity,SKU Unit Original Price,Created Time',
      '',
      '97005,Đã hoàn tất,9837585459,1,100000,20/11/2026 10:00:00',
    ].join('\n');

    const error = await importTiktokOrders(
      testDb.db,
      adminA,
      {
        shopId: shopA,
        confirmShop: true,
        fileName: 'orders_fake.csv',
        fileSize: new TextEncoder().encode(text).length,
        sheet: null,
        text,
      },
      TEST_BUYER_KEY_SECRET,
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ImportError);
    expect((error as ImportError).message).toContain('A Shopee');
    expect(await rowsOf(tx => tx.select().from(importBatch))).toEqual([]);
  });
});

describe('first import of a shop (Q-IMP-9)', () => {
  it('should report a shop with no import yet as a first import, and not after one', async () => {
    expect(await firstImportOfShop(testDb.db, adminA, shopA)).toBe(true);

    await importTiktokAffiliate(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: 'affiliate_orders_fake.csv',
      fileSize: 10,
      sheet: 'Sheet1',
      text: affiliateText('97100'),
    });

    expect(await firstImportOfShop(testDb.db, adminA, shopA)).toBe(false);
  });

  it('should refuse a first import that is not confirmed, and accept one that is', () => {
    expect(shopConfirmationProblem(true, false)).toContain('first import');
    expect(shopConfirmationProblem(true, true)).toBeNull();
    expect(shopConfirmationProblem(false, false)).toBeNull();
  });
});
