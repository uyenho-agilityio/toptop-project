// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  importBatch,
  listing,
  member,
  shop,
  sku,
  user,
} from '../database/tables';
import {
  importTiktokProducts,
  previewTiktokProductsImport,
} from '../import-products';
import { ImportError } from '../import-orders';

// The platform product file import (T-135, spec m3-catalog, Q-MAP-1, Q-MAP-3, Q-MAP-5).
// Every test runs as the app role, so RLS is in force. The fixture is fake: the header
// is on line 1, lines 2 to 5 are the platform's own rows, data starts on line 6.

const header = [
  'product_id',
  'category',
  'product_name',
  'product_status',
  'sku_id',
  'variation_name',
  'variation_value',
  'price',
  'seller_sku',
  'warehouse_quantity/1',
];

const preamble = ['metric', 'Mã sản phẩm', 'Bắt buộc', 'Gợi ý'];

const productRow = (overrides: Record<string, string> = {}) => {
  const values: Record<string, string> = {
    product_id: '9801',
    category: 'FAKE category',
    product_name: 'FAKE product',
    product_status: 'Trên kệ(1)',
    sku_id: '9837585451',
    variation_name: 'FAKE option',
    variation_value: 'FAKE value',
    price: '4500000',
    seller_sku: '967796869451',
    'warehouse_quantity/1': '100',
    ...overrides,
  };
  return header.map(column => values[column] ?? '');
};

const csvOf = (rows: string[][]) =>
  [header, ...preamble.map(line => [line]), ...rows]
    .map(row => row.join(','))
    .join('\n');

const FIRST = productRow();
const SECOND = productRow({ sku_id: '9837585452', seller_sku: '967796869452' });

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userA = { businessId: 'biz-a', userId: 'user-c' };

let testDb: TestDb;
let shopA = '';

const importText = (text: string, scope = adminA) =>
  importTiktokProducts(testDb.db, scope, {
    shopId: shopA,
    confirmShop: true,
    fileName: '911211411110011799116115.csv',
    fileSize: new TextEncoder().encode(text).length,
    sheet: 'Template',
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
    truncate listing_component, listing, sku, product, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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

describe('importTiktokProducts: writing a file', () => {
  it('should create a pending listing for each new sku_id, with the batch', async () => {
    const result = await importText(csvOf([FIRST, SECOND]));

    expect(result.counts).toMatchObject({
      total: 2,
      new: 2,
      updated: 0,
      unchanged: 0,
    });

    const listings = await rowsOf(tx => tx.select().from(listing));
    expect(listings).toHaveLength(2);
    expect(
      listings.find(row => row.platformSkuId === '9837585451'),
    ).toMatchObject({
      name: 'FAKE product',
      variation: 'FAKE value',
      sellerSku: '967796869451',
      status: 'pending',
      raw: expect.objectContaining({
        price: '4500000',
        product_status: 'Trên kệ(1)',
      }),
    });

    const [kept] = await rowsOf(tx => tx.select().from(listing));
    expect(kept.raw).toMatchObject({ 'warehouse_quantity/1': '100' });

    const [batch] = await rowsOf(tx => tx.select().from(importBatch));
    expect(batch).toMatchObject({
      fileKind: 'tiktok_shop_products',
      totalRows: 2,
      newRows: 2,
      importedBy: 'user-a',
    });
  });

  it('should create no item when a platform product is imported, only the pending listing', async () => {
    await importText(csvOf([FIRST]));
    const items = await rowsOf(tx => tx.select().from(sku));
    expect(items).toHaveLength(0);
    const listings = await rowsOf(tx => tx.select().from(listing));
    expect(listings).toHaveLength(1);
    expect(listings[0].status).toBe('pending');
  });

  it('should refuse a file for a shop that is not on TikTok Shop', async () => {
    const shopB = (await rowsOf(tx => tx.select().from(shop))).find(
      row => row.name === 'A Shopee',
    )!;
    await expect(
      importTiktokProducts(testDb.db, adminA, {
        shopId: shopB.id,
        confirmShop: true,
        fileName: '911211411110011799116115.csv',
        fileSize: 10,
        sheet: 'Template',
        text: csvOf([FIRST]),
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(0);
  });

  it('should add nothing when the same file is imported again', async () => {
    await importText(csvOf([FIRST, SECOND]));
    const again = await importText(csvOf([FIRST, SECOND]));

    expect(again.counts).toMatchObject({
      total: 2,
      new: 0,
      updated: 0,
      unchanged: 2,
    });
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(2);
    expect(await rowsOf(tx => tx.select().from(sku))).toHaveLength(0);
  });

  it('should update a stored product whose price changed, and keep its status', async () => {
    await importText(csvOf([FIRST]));
    const again = await importText(csvOf([productRow({ price: '4000000' })]));

    expect(again.counts).toMatchObject({ new: 0, updated: 1, unchanged: 0 });
    const [stored] = await rowsOf(tx => tx.select().from(listing));
    expect(stored).toMatchObject({
      status: 'pending',
      raw: expect.objectContaining({ price: '4000000' }),
    });
  });

  it('should update a stored product whose warehouse figure changed, and keep its status', async () => {
    await importText(csvOf([FIRST]));
    const again = await importText(
      csvOf([productRow({ 'warehouse_quantity/1': '90' })]),
    );

    expect(again.counts).toMatchObject({ new: 0, updated: 1, unchanged: 0 });
    const [stored] = await rowsOf(tx => tx.select().from(listing));
    expect(stored).toMatchObject({
      status: 'pending',
      raw: expect.objectContaining({ 'warehouse_quantity/1': '90' }),
    });
  });

  it('should keep a linked listing linked when its values change', async () => {
    await importText(csvOf([FIRST]));
    await rowsOf(tx =>
      tx
        .update(listing)
        .set({ status: 'linked' })
        .where(eq(listing.platformSkuId, '9837585451')),
    );
    await importText(csvOf([productRow({ product_name: 'FAKE renamed' })]));

    const [stored] = await rowsOf(tx => tx.select().from(listing));
    expect(stored).toMatchObject({ name: 'FAKE renamed', status: 'linked' });
  });
});

describe('importTiktokProducts: tenant isolation', () => {
  it('should refuse an Admin of Business A a shop of Business B, and write nothing', async () => {
    const adminB = { businessId: 'biz-b', userId: 'user-b' };
    const shopsB = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(shop),
    );
    const shopBId = shopsB[0].id;

    await expect(
      importTiktokProducts(testDb.db, adminA, {
        shopId: shopBId,
        confirmShop: true,
        fileName: '911211411110011799116115.csv',
        fileSize: 10,
        sheet: 'Template',
        text: csvOf([FIRST]),
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(0);
  });
});

describe('importTiktokProducts: refusing a file', () => {
  it('should refuse the whole file when one row has no sku_id, and write nothing', async () => {
    const bad = productRow({ sku_id: '' });
    const attempt = importText(csvOf([FIRST, bad]));

    await expect(attempt).rejects.toBeInstanceOf(ImportError);
    await expect(attempt).rejects.toMatchObject({
      status: 422,
      problems: [{ row: 7, column: 'sku_id', reason: 'required' }],
    });
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(0);
    expect(await rowsOf(tx => tx.select().from(importBatch))).toHaveLength(0);
  });

  it('should refuse the file for a User, and write nothing', async () => {
    await expect(importText(csvOf([FIRST]), userA)).rejects.toThrow();
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(0);
  });
});

describe('the period of a products file', () => {
  it('should show no period in the preview, since a products file has none (T-148)', async () => {
    const preview = await previewTiktokProductsImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: '911211411110011799116115.csv',
      fileSize: 10,
      sheet: 'Template',
      text: csvOf([FIRST]),
    });

    expect(preview.period).toBeNull();
  });
});

describe('previewTiktokProductsImport', () => {
  it('should count the rows and write nothing', async () => {
    const preview = await previewTiktokProductsImport(testDb.db, adminA, {
      shopId: shopA,
      confirmShop: true,
      fileName: '911211411110011799116115.csv',
      fileSize: 10,
      sheet: 'Template',
      text: csvOf([FIRST, SECOND]),
    });
    expect(preview.counts).toMatchObject({ total: 2, new: 2 });
    expect(await rowsOf(tx => tx.select().from(listing))).toHaveLength(0);
  });
});
