// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  product,
  sku,
  stockLocation,
  stockMovement,
  stockSerial,
} from '../database/tables';

// Row-level security on serial units (T-136, spec m3-inventory Q-FND-2, Q-TRK-5). A Business
// sees only its own units. The app role can add a unit and move its status and order link,
// but never change the serial text. A serial is unique within one Business only.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

const PRODUCT_A = '00000000-0000-4000-8000-0000000000a1';
const SKU_A = '00000000-0000-4000-8000-0000000000b1';
const LOCATION_A = '00000000-0000-4000-8000-0000000000d1';
const MOVEMENT_A = '00000000-0000-4000-8000-0000000000f1';
const UNIT_A = '00000000-0000-4000-8000-0000000000a9';
const PRODUCT_B = '00000000-0000-4000-8000-0000000000a2';
const SKU_B = '00000000-0000-4000-8000-0000000000b2';
const LOCATION_B = '00000000-0000-4000-8000-0000000000d2';
const MOVEMENT_B = '00000000-0000-4000-8000-0000000000f2';

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate stock_serial, stock_movement, stock_location, sku, product, product_category, data_change_log, member_permission, member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  // Seeded as the owner, which bypasses row-level security, before the app role runs.
  await testDb.db.insert(product).values([
    { id: PRODUCT_A, businessId: 'biz-a', name: 'Dien thoai A' },
    { id: PRODUCT_B, businessId: 'biz-b', name: 'Dien thoai B' },
  ]);
  await testDb.db.insert(sku).values([
    {
      id: SKU_A,
      businessId: 'biz-a',
      productId: PRODUCT_A,
      code: 'A-01',
      unit: 'cai',
    },
    {
      id: SKU_B,
      businessId: 'biz-b',
      productId: PRODUCT_B,
      code: 'B-01',
      unit: 'cai',
    },
  ]);
  await testDb.db.insert(stockLocation).values([
    { id: LOCATION_A, businessId: 'biz-a', name: 'Kho', isDefault: true },
    { id: LOCATION_B, businessId: 'biz-b', name: 'Kho', isDefault: true },
  ]);
  await testDb.db.insert(stockMovement).values([
    {
      id: MOVEMENT_A,
      businessId: 'biz-a',
      skuId: SKU_A,
      locationId: LOCATION_A,
      movementType: 'receipt',
      quantity: 1,
      effectiveDate: '2026-12-15',
      createdBy: 'user-a',
    },
    {
      id: MOVEMENT_B,
      businessId: 'biz-b',
      skuId: SKU_B,
      locationId: LOCATION_B,
      movementType: 'receipt',
      quantity: 1,
      effectiveDate: '2026-12-15',
      createdBy: 'user-b',
    },
  ]);
  await testDb.db.insert(stockSerial).values([
    {
      id: UNIT_A,
      businessId: 'biz-a',
      skuId: SKU_A,
      serial: '860000000001',
      receivedMovementId: MOVEMENT_A,
      receivedOn: '2026-12-15',
    },
    {
      businessId: 'biz-b',
      skuId: SKU_B,
      serial: '860000000002',
      receivedMovementId: MOVEMENT_B,
      receivedOn: '2026-12-15',
    },
  ]);
  await testDb.actAsApp();
});

describe('stock_serial: row-level security', () => {
  it('should show a Business only its own units', async () => {
    const seenByB = await withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.select().from(stockSerial),
    );
    const seenByA = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockSerial),
    );

    expect(seenByB.map(unit => unit.serial)).toEqual(['860000000002']);
    expect(seenByA.map(unit => unit.serial)).toEqual(['860000000001']);
  });

  it('should refuse a unit written under another Business id', async () => {
    const attempt = withBusiness(testDb.db, adminB, ({ tx }) =>
      tx.insert(stockSerial).values({
        businessId: 'biz-a',
        skuId: SKU_A,
        serial: '860000000009',
        receivedMovementId: MOVEMENT_A,
        receivedOn: '2026-12-15',
      }),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/row-level security/),
      }),
    });
  });

  it('should let a Business hold a serial that another Business also holds', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.insert(stockSerial).values({
        businessId: 'biz-a',
        skuId: SKU_A,
        serial: '860000000002',
        receivedMovementId: MOVEMENT_A,
        receivedOn: '2026-12-15',
      }),
    );

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockSerial),
    );
    expect(rows.map(unit => unit.serial).sort()).toEqual([
      '860000000001',
      '860000000002',
    ]);
  });

  it('should refuse a second copy of a serial within the same Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.insert(stockSerial).values({
        businessId: 'biz-a',
        skuId: SKU_A,
        serial: '860000000001',
        receivedMovementId: MOVEMENT_A,
        receivedOn: '2026-12-15',
      }),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({ code: '23505' }),
    });
  });

  it('should let the app role move a unit to sold with its sale date', async () => {
    await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(stockSerial)
        .set({ status: 'sold', soldOn: '2026-12-15' })
        .where(eq(stockSerial.id, UNIT_A)),
    );

    const [unit] = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(stockSerial).where(eq(stockSerial.id, UNIT_A)),
    );
    expect(unit.status).toBe('sold');
  });

  it('should refuse a change to the serial text, even by its own Business', async () => {
    const attempt = withBusiness(testDb.db, adminA, ({ tx }) =>
      tx
        .update(stockSerial)
        .set({ serial: '860000000777' })
        .where(eq(stockSerial.id, UNIT_A)),
    );

    await expect(attempt).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/permission denied/),
      }),
    });
  });
});
