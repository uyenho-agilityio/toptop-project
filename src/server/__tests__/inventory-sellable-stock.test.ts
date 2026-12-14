// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { product, sku, stockLocation } from '../database/tables';
import { listInventoryItems } from '../inventory-items';
import { splitStockIntoLots } from '../lots';
import { postManualMovement } from '../stock-movements';

// The stock figure on the inventory tab is the sellable stock (T-68, spec m3-inventory Q-TRK-3):
// units in lots that have expired do not count, even before they are written off. Worked out by
// hand: 10 units, of which 4 are in a lot that expired on 10 December 2026, so 6 are sellable.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const PRODUCT_ID = '00000000-0000-4000-8000-0000000000a1';
const SKU_ID = '00000000-0000-4000-8000-0000000000b1';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_movement, stock_lot, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(stockLocation).values({
    businessId: 'biz-a',
    name: 'Default',
    isDefault: true,
  });
  await testDb.db
    .insert(product)
    .values({ id: PRODUCT_ID, businessId: 'biz-a', name: 'Ao so mi' });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'AO-01',
    unit: 'cai',
  });
  await testDb.actAsApp();

  await postManualMovement(testDb.db, adminA, {
    skuId: SKU_ID,
    movementType: 'count',
    quantity: 10,
    effectiveDate: '2026-12-01',
  });
  await splitStockIntoLots(testDb.db, adminA, SKU_ID, [
    { lotCode: 'LOT-OLD', expiresOn: '2026-12-10', quantity: 4 },
    { lotCode: 'LOT-NEW', expiresOn: '2027-06-30', quantity: 6 },
  ]);
});

describe('listInventoryItems: sellable stock', () => {
  it('should show the stock without the units of lots that have expired', async () => {
    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.items.find(item => item.id === SKU_ID)?.stock).toBe(6);
  });
});
