// @vitest-environment node
import { TEST_BUYER_KEY_SECRET } from '../database/__tests__/test-db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  listing,
  listingComponent,
  member,
  product,
  shop,
  sku,
  stockLocation,
  user,
} from '../database/tables';
import { confirmListings } from '../listings';
import { importTiktokOrders } from '../import-orders';
import { stockFor } from '../stock-movements';

// Stock from platform orders (T-73, spec m3-inventory Q-STK-3). Every test runs as the app
// role, so RLS is in force. Figures are worked out by hand: a sold line of 2 units of a SKU
// whose listing has one component of quantity 1 deducts -2.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const SKU_ID = '00000000-0000-4000-8000-0000000000c1';
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000c0';
const LISTING_ID = '00000000-0000-4000-8000-0000000000d1';

const csvOf = (rows: string[][]) =>
  [
    [
      'Order ID',
      'Order Status',
      'SKU ID',
      'Product Name',
      'Variation',
      'Quantity',
      'SKU Unit Original Price',
      'Created Time',
    ].join(','),
    'FAKE description row, skipped on import',
    ...rows.map(row => row.join(',')),
  ].join('\n');

const soldLine = (orderId: string, skuId = '9000000101', quantity = '2') => [
  orderId,
  'Đã vận chuyển',
  skuId,
  'Fake B',
  '',
  quantity,
  '100000',
  '01/12/2026 09:00:00',
];

let testDb: TestDb;
let shopA = '';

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

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_return, stock_movement, stock_location, listing_component, listing, sku, product, order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  await testDb.db.insert(stockLocation).values({
    businessId: 'biz-a',
    name: 'Default',
    isDefault: true,
  });
  await testDb.db.insert(product).values({
    id: PRODUCT_ID,
    businessId: 'biz-a',
    name: 'Ao so mi',
  });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
  });
  await testDb.db.insert(listing).values({
    id: LISTING_ID,
    businessId: 'biz-a',
    shopId: shopA,
    platformSkuId: '9000000101',
    name: 'Fake B',
    status: 'linked',
  });
  await testDb.db.insert(listingComponent).values({
    businessId: 'biz-a',
    listingId: LISTING_ID,
    skuId: SKU_ID,
    quantity: 1,
  });
  await testDb.actAsApp();
});

describe('importTiktokOrders: stock from orders', () => {
  it('should deduct the sold 2 units when an order is imported', async () => {
    await importText(csvOf([soldLine('93001')]));

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(-2);
  });

  it('should deduct nothing more when the same file is imported again', async () => {
    const text = csvOf([soldLine('93001')]);
    await importText(text);
    await importText(text);

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(-2);
  });

  it('should post nothing when the import is refused', async () => {
    await expect(
      importText(csvOf([soldLine('93002', '9000000101', '0')])),
    ).rejects.toThrow();

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(0);
  });
});

describe('confirmListings: orders of a pending product', () => {
  it('should deduct the orders of a product only when the Admin confirms it', async () => {
    const PENDING_LISTING_ID = '00000000-0000-4000-8000-0000000000e1';
    await testDb.client.exec(`reset role;`);
    await testDb.db.insert(listing).values({
      id: PENDING_LISTING_ID,
      businessId: 'biz-a',
      shopId: shopA,
      platformSkuId: '9000000202',
      name: 'Fake C',
      status: 'pending',
    });
    await testDb.db.insert(sku).values({
      id: '00000000-0000-4000-8000-0000000000c2',
      businessId: 'biz-a',
      productId: PRODUCT_ID,
      code: 'AO-02',
      unit: 'cai',
    });
    await testDb.db.insert(listingComponent).values({
      businessId: 'biz-a',
      listingId: PENDING_LISTING_ID,
      skuId: '00000000-0000-4000-8000-0000000000c2',
      quantity: 1,
    });
    await testDb.actAsApp();
    await importText(csvOf([soldLine('93003', '9000000202', '3')]));
    expect(
      await stockFor(testDb.db, adminA, '00000000-0000-4000-8000-0000000000c2'),
    ).toBe(0);

    await confirmListings(
      testDb.db,
      { ...adminA },
      {
        action: 'single',
        listingIds: [PENDING_LISTING_ID],
        components: [],
        unit: 'cai',
      },
    );

    expect(
      await stockFor(testDb.db, adminA, '00000000-0000-4000-8000-0000000000c2'),
    ).toBe(-3);
  });
});
