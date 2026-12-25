// @vitest-environment node
import { TEST_BUYER_KEY_SECRET } from '../database/__tests__/test-db';
import { eq } from 'drizzle-orm';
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
import { importTiktokOrders } from '../import-orders';
import { listLots, splitStockIntoLots } from '../lots';
import { withBusiness } from '../database/scope';
import { postManualMovement, stockFor } from '../stock-movements';

// Platform sales of a lot-tracked item leave the lots soonest to expire first (T-68, spec
// m3-inventory Q-TRK-3). Figures are worked out by hand: two lots, 3 units expiring in January
// and 7 in June; a sale of 5 takes all 3 from January and 2 from June.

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

const soldLine = (orderId: string, quantity: string) => [
  orderId,
  'Đã vận chuyển',
  '9000000101',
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
    truncate stock_return, stock_lot, stock_movement, stock_location, listing_component, listing, sku, product, order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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

  await postManualMovement(testDb.db, adminA, {
    skuId: SKU_ID,
    movementType: 'receipt',
    unitCost: 100_000,
    quantity: 10,
    reasonCode: 'supplier_short',
    effectiveDate: '2026-12-01',
  });
  await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
    { lotCode: 'LOT-JAN', expiresOn: '2027-01-31', quantity: 3 },
    { lotCode: 'LOT-JUN', expiresOn: '2027-06-30', quantity: 7 },
  ]);
  await withBusiness(testDb.db, adminA, ({ tx }) =>
    tx
      .update(product)
      .set({ trackingMode: 'lot' })
      .where(eq(product.id, PRODUCT_ID)),
  );
});

describe('importTiktokOrders: sales of a lot-tracked item', () => {
  it('should take a sale from the lot expiring soonest first, then the next lot', async () => {
    await importText(csvOf([soldLine('94001', '5')]));

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(5);
    const lots = await listLots(testDb.db, adminA, SKU_ID);
    expect(lots.map(lot => [lot.lotCode, lot.quantity])).toEqual([
      ['LOT-JAN', 0],
      ['LOT-JUN', 5],
    ]);
  });
});
