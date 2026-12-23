// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { product, sku, stockLocation, stockLot } from '../database/tables';
import { latestLotCostOf, saleValueOfPiece } from '../lot-stock';
import { receiveIntoLot } from '../stock-movements';

// Cost of goods per lot (T-27, spec Q-ANL-1, Q-PRF-4, P-VAL-4). Worked by hand:
// lot L01 is received 10 units at 500 000; the same code at 600 000 is its own lot L01-2.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const PRODUCT_ID = '00000000-0000-4000-8000-0000000000e0';
const SKU_ID = '00000000-0000-4000-8000-0000000000e1';
const RECEIVED_ON = '2026-12-18';
const EXPIRES_ON = '2027-06-01';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_lot, stock_movement, stock_location, sku, product, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(stockLocation).values({
    businessId: 'biz-a',
    name: 'Default',
    isDefault: true,
  });
  await testDb.db.insert(product).values({
    id: PRODUCT_ID,
    businessId: 'biz-a',
    name: 'Sua me va be',
    trackingMode: 'lot',
  });
  await testDb.db.insert(sku).values({
    id: SKU_ID,
    businessId: 'biz-a',
    productId: PRODUCT_ID,
    code: 'SUA-01',
    unit: 'hop',
  });
  await testDb.actAsApp();
});

const receive = (lotCode: string, unitCost: number | null) =>
  withBusiness(testDb.db, adminA, context =>
    receiveIntoLot(
      context,
      SKU_ID,
      { lotCode, expiresOn: EXPIRES_ON },
      RECEIVED_ON,
      unitCost,
    ),
  );

describe('receiveIntoLot with a unit cost', () => {
  it('should store the receipt unit cost on the new lot', async () => {
    const id = await receive('L01', 500_000);

    const [row] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockLot).where(eq(stockLot.id, id)),
    );
    expect(row.unitCost).toBe(500_000);
  });

  it('should reuse the lot when the receipt has the same unit cost', async () => {
    const first = await receive('L01', 500_000);
    const again = await receive('L01', 500_000);

    expect(again).toBe(first);
  });

  it('should create its own lot when the unit cost differs', async () => {
    const first = await receive('L01', 500_000);
    const second = await receive('L01', 600_000);

    expect(second).not.toBe(first);
    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .select({ lotCode: stockLot.lotCode, unitCost: stockLot.unitCost })
        .from(stockLot)
        .where(eq(stockLot.skuId, SKU_ID)),
    );
    expect(rows.map(row => [row.lotCode, row.unitCost]).sort()).toEqual([
      ['L01', 500_000],
      ['L01-2', 600_000],
    ]);
  });
});

describe('sale and shortfall cost', () => {
  it('should value a lot piece at its own lot cost', async () => {
    const id = await receive('L01', 500_000);

    const value = await withBusiness(testDb.db, adminA, context =>
      saleValueOfPiece(context, SKU_ID, { lotId: id, quantity: 10 }),
    );

    expect(value).toBe(5_000_000);
  });

  it('should return null for a lot piece whose lot has no cost', async () => {
    const id = await receive('L01', null);

    const value = await withBusiness(testDb.db, adminA, context =>
      saleValueOfPiece(context, SKU_ID, { lotId: id, quantity: 10 }),
    );

    expect(value).toBeNull();
  });

  it('should price a shortfall at the latest receipt lot cost', async () => {
    await receive('L01', 500_000);
    await receive('L01', 600_000);

    const latest = await withBusiness(testDb.db, adminA, context =>
      latestLotCostOf(context, SKU_ID),
    );
    const value = await withBusiness(testDb.db, adminA, context =>
      saleValueOfPiece(context, SKU_ID, { lotId: null, quantity: 4 }),
    );

    expect(latest).toBe(600_000);
    expect(value).toBe(2_400_000);
  });
});

describe('receipt into a lot with no cost yet', () => {
  it('should give the lot the first priced receipt cost as the app role', async () => {
    const id = await receive('L01', null);

    const again = await receive('L01', 500_000);

    expect(again).toBe(id);
    const [row] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockLot).where(eq(stockLot.id, id)),
    );
    expect(row.unitCost).toBe(500_000);
  });
});

describe('sale of a quantity-tracked item with no stock on hand', () => {
  it('should return null (cost unknown) instead of 0 when nothing is priced', async () => {
    await testDb.client.exec('reset role;');
    await testDb.db.insert(product).values({
      id: '00000000-0000-4000-8000-0000000000e5',
      businessId: 'biz-a',
      name: 'Sua bot',
      trackingMode: 'quantity',
    });
    await testDb.db.insert(sku).values({
      id: '00000000-0000-4000-8000-0000000000e6',
      businessId: 'biz-a',
      productId: '00000000-0000-4000-8000-0000000000e5',
      code: 'BOT-01',
      unit: 'hop',
    });

    await testDb.actAsApp();
    const value = await withBusiness(testDb.db, adminA, context =>
      saleValueOfPiece(context, '00000000-0000-4000-8000-0000000000e6', {
        lotId: null,
        quantity: 2,
      }),
    );

    expect(value).toBeNull();
  }, 60_000);
});
