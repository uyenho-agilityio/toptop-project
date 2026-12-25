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
  orderLine,
  product,
  shop,
  sku,
  stockLocation,
  stockReturn,
  user,
} from '../database/tables';
import { importTiktokOrders } from '../import-orders';
import { withBusiness } from '../database/scope';
import { listWaitingReturns } from '../stock-returns';

const PAGE = { page: 1, pageSize: 15 };

// Row-level security on returns awaiting receipt (T-73, spec m3-inventory Q-FND-2).
// A Business sees only its own returns, and the app role cannot remove a return.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const SKU_ID = '00000000-0000-4000-8000-0000000000c1';
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000c0';
const LISTING_ID = '00000000-0000-4000-8000-0000000000d1';

let testDb: TestDb;
let shopA = '';

const csv = (orderId: string) =>
  [
    'Order ID,Order Status,SKU ID,Product Name,Variation,Quantity,SKU Unit Original Price,Created Time',
    'FAKE description row, skipped on import',
    `${orderId},Đã vận chuyển,9000000101,Fake B,,2,100000,01/12/2026 09:00:00`,
  ].join('\n');

// A sold line of 2 units, then a waiting return of the same 2 units (inserted as the owner).
const soldAndWaiting = async (orderId: string) => {
  await importTiktokOrders(
    testDb.db,
    adminA,
    {
      shopId: shopA,
      confirmShop: true,
      fileName: 'orders.csv',
      sheet: null,
      fileSize: 1,
      text: csv(orderId),
    },
    TEST_BUYER_KEY_SECRET,
  );
  await testDb.client.exec('reset role;');
  const [line] = await testDb.db.select().from(orderLine);
  await testDb.db.insert(stockReturn).values({
    businessId: 'biz-a',
    orderLineId: line.id,
    skuId: SKU_ID,
    quantity: 2,
    state: 'awaiting',
  });
  const [waiting] = await testDb.db.select().from(stockReturn);
  await testDb.actAsApp();
  return waiting.id;
};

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

describe('returns awaiting receipt: row-level security', () => {
  it('should show a Business no return of another Business', async () => {
    await soldAndWaiting('95001');

    expect(
      (await listWaitingReturns(testDb.db, adminA, PAGE)).returns,
    ).toHaveLength(1);
    expect(
      (await listWaitingReturns(testDb.db, adminB, PAGE)).returns,
    ).toHaveLength(0);
  });

  it('should refuse the app role a delete of a return', async () => {
    await soldAndWaiting('95002');

    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.delete(stockReturn).then(() => undefined),
      ),
    ).rejects.toThrow();
  });
});
