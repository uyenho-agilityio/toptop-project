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
  memberPermission,
  orderLine,
  product,
  shop,
  sku,
  stockLocation,
  stockMovement,
  stockReturn,
  user,
} from '../database/tables';
import { importTiktokOrders } from '../import-orders';
import {
  listWaitingReturns,
  resolveReturn,
  StockReturnError,
} from '../stock-returns';
import { stockFor } from '../stock-movements';

const PAGE = { page: 1, pageSize: 15 };

// Returns awaiting receipt (T-73, spec m3-inventory Q-STK-5). Every test runs as the app
// role, so RLS is in force. A sale of 2 units leaves stock at -2; the figures below follow.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const userC = { businessId: 'biz-a', userId: 'user-c' };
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
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'inventory',
    levelCode: 'view',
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

describe('resolveReturn', () => {
  it('should add the units back when the Admin chooses Sellable', async () => {
    const id = await soldAndWaiting('94001');

    await resolveReturn(testDb.db, adminA, id, { choice: 'sellable' });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(0);
  });

  it('should give a sellable return back at the cost the units left at (P-VAL-1)', async () => {
    // 2 priced units worth 40 are sold: the sale takes all 40 out; returning them gives 40 back.
    await testDb.client.exec('reset role;');
    const [location] = await testDb.db
      .select({ id: stockLocation.id })
      .from(stockLocation)
      .where(eq(stockLocation.businessId, 'biz-a'));
    await testDb.db.insert(stockMovement).values({
      businessId: 'biz-a',
      skuId: SKU_ID,
      locationId: location.id,
      movementType: 'receipt',
      quantity: 2,
      effectiveDate: '2026-12-01',
      createdBy: 'user-a',
      value: 40,
    });
    await testDb.db
      .update(sku)
      .set({ stockValue: 40 })
      .where(eq(sku.id, SKU_ID));
    await testDb.actAsApp();
    const id = await soldAndWaiting('94010');

    await resolveReturn(testDb.db, adminA, id, { choice: 'sellable' });

    await testDb.client.exec('reset role;');
    const [row] = await testDb.db
      .select({ stockValue: sku.stockValue })
      .from(sku)
      .where(eq(sku.id, SKU_ID));
    await testDb.actAsApp();
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(2);
    expect(row.stockValue).toBe(40);
  });

  it('should add nothing back when the Admin chooses Damaged with a listed reason', async () => {
    const id = await soldAndWaiting('94002');

    await resolveReturn(testDb.db, adminA, id, {
      choice: 'damaged',
      reasonCode: 'damaged_in_transit',
    });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(-2);
  });

  it('should add nothing back when the Admin chooses Not received', async () => {
    const id = await soldAndWaiting('94003');

    await resolveReturn(testDb.db, adminA, id, { choice: 'not_received' });

    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(-2);
  });

  it('should refuse a choice from a User', async () => {
    const id = await soldAndWaiting('94004');

    await expect(
      resolveReturn(testDb.db, userC, id, { choice: 'sellable' }),
    ).rejects.toBeInstanceOf(StockReturnError);
  });

  it('should refuse a return that is already resolved', async () => {
    const id = await soldAndWaiting('94005');
    await resolveReturn(testDb.db, adminA, id, { choice: 'not_received' });

    await expect(
      resolveReturn(testDb.db, adminA, id, { choice: 'sellable' }),
    ).rejects.toBeInstanceOf(StockReturnError);
  });
});

describe('resolveReturn: one restock only', () => {
  it('should refuse a second Sellable and post the restock once', async () => {
    const id = await soldAndWaiting('94007');
    await resolveReturn(testDb.db, adminA, id, { choice: 'sellable' });

    await expect(
      resolveReturn(testDb.db, adminA, id, { choice: 'sellable' }),
    ).rejects.toBeInstanceOf(StockReturnError);
    expect(await stockFor(testDb.db, adminA, SKU_ID)).toBe(0);
  });

  it('should refuse an Admin of another Business and leave the return waiting', async () => {
    const id = await soldAndWaiting('94008');

    await expect(
      resolveReturn(testDb.db, adminB, id, { choice: 'sellable' }),
    ).rejects.toBeInstanceOf(StockReturnError);
    expect(
      (await listWaitingReturns(testDb.db, adminA, PAGE)).returns,
    ).toHaveLength(1);
  });
});

describe('listWaitingReturns', () => {
  it('should show the waiting return to a User, read-only', async () => {
    await soldAndWaiting('94006');

    const { returns: rows } = await listWaitingReturns(testDb.db, userC, PAGE);

    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(2);
  });
});
