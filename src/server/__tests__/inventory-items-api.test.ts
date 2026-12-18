// @vitest-environment node
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createInventoryItemInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { createInventoryItem } from '../inventory-items';
import { updateInventoryItemRoute } from '../inventory-items-api';
import { postManualMovement } from '../stock-movements';

// The inventory item route answers a lot-mode refusal as HTTP 409 with the reason (T-67).
// The database is the test one; the route runs as the Admin of Business A.

let testDb: TestDb;

vi.mock('../env', () => ({
  getServerEnv: () => ({ DATABASE_URL: 'postgres://test' }),
}));

vi.mock('../database', async importOriginal => ({
  ...(await importOriginal<typeof import('../database')>()),
  createDb: () => testDb.db,
}));

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate sku, product, product_category, data_change_log, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.actAsApp();
});

const adminA = { businessId: 'biz-a', userId: 'user-a' };

const stockedItem = async () => {
  const item = await createInventoryItem(
    testDb.db,
    adminA,
    createInventoryItemInputSchema.parse({
      name: 'Ao so mi',
      unit: 'cai',
      code: 'AO-01',
    }),
  );
  await postManualMovement(testDb.db, adminA, {
    skuId: item.id,
    movementType: 'receipt',
    unitCost: 100_000,
    quantity: 10,
    reasonCode: 'supplier_short',
    effectiveDate: '2026-12-01',
  });
  return item;
};

const patch = (itemId: string, body: unknown) =>
  updateInventoryItemRoute(
    'user-a',
    itemId,
    new Request('http://localhost/api/inventory-items/x', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

describe('updateInventoryItemRoute for an account without a Business', () => {
  it('should answer 403 as JSON when the account has no Business', async () => {
    const item = await stockedItem();

    const response = await updateInventoryItemRoute(
      'user-without-business',
      item.id,
      new Request('http://localhost/api/inventory-items/x', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trackingMode: 'lot' }),
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'No Business for this account',
    });
  });
});

describe('updateInventoryItemRoute tracking mode with stock (T-67)', () => {
  it('should answer 409 with the reason when lot tracking is refused for stock on hand', async () => {
    const item = await stockedItem();

    const response = await patch(item.id, { trackingMode: 'lot' });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: 'Split the stock on hand into lots first',
      reason: 'split_stock_first',
    });
  });

  it('should answer 409 with the reason when serial tracking is refused for stock on hand', async () => {
    const item = await stockedItem();

    const response = await patch(item.id, { trackingMode: 'serial' });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      reason: 'serial_stock_blocked',
    });
  });
});
