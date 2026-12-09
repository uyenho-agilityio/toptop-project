// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createInventoryItemInputSchema,
  updateInventoryItemInputSchema,
} from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import { member, memberPermission, user } from '../database/tables';
import {
  createInventoryItem,
  listInventoryItems,
  updateInventoryItem,
} from '../inventory-items';

// Product attributes as configuration (T-66, spec m3-catalog, Q-CAT-3, Q-CAT-8, Q-TRK-1,
// Q-ROP-1). Every test runs as the app role, so RLS is in force, as in production.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };

// Seed and setup run as the superuser (RLS off); the test itself runs as the app role.
const asSuperuser = async (sql: string) => {
  await testDb.client.exec(`reset role; ${sql}; set role toptop_app;`);
};

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate sku_purchase_unit, sku, product, product_category, data_change_log,
      member_permission, member, invitation, shop, organization, "user"
      restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values([{ id: 'user-c', name: 'User C', email: 'user-c@example.com' }]);
  await testDb.db.insert(member).values([
    {
      id: 'member-c',
      organizationId: 'biz-a',
      userId: 'user-c',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'inventory',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

const newItem = (overrides: Record<string, unknown> = {}) =>
  createInventoryItemInputSchema.parse({
    name: 'Ao so mi',
    unit: 'cai',
    ...overrides,
  });

describe('createInventoryItem with attributes', () => {
  it('should default to quantity-only tracking, safety stock 0 and no lead time or purchase unit', async () => {
    const item = await createInventoryItem(testDb.db, adminA, newItem());

    expect(item).toMatchObject({
      trackingMode: 'quantity',
      optionNames: [],
      optionValues: [],
      purchaseUnit: null,
      leadTimeDays: null,
      safetyStock: 0,
      reorderLevel: null,
    });
  });

  it('should save the tracking mode, variant names and values, purchase unit, lead time, safety stock and reorder level', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({
        trackingMode: 'lot',
        optionNames: ['Size', 'Colour'],
        optionValues: ['M', 'Red'],
        purchaseUnit: { name: 'Box', factor: 12 },
        leadTimeDays: 5,
        safetyStock: 20,
        reorderLevel: 40,
      }),
    );

    expect(item).toMatchObject({
      trackingMode: 'lot',
      optionNames: ['Size', 'Colour'],
      optionValues: ['M', 'Red'],
      variant: 'M / Red',
      purchaseUnit: { name: 'Box', factor: 12 },
      leadTimeDays: 5,
      safetyStock: 20,
      reorderLevel: 40,
    });
  });

  it('should refuse more item variant values than the product has variant names', async () => {
    await expect(
      createInventoryItem(
        testDb.db,
        adminA,
        newItem({ optionNames: ['Size'], optionValues: ['M', 'Red'] }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('updateInventoryItem with attributes', () => {
  it('should change the purchase unit and remove it when it is cleared', async () => {
    const created = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ purchaseUnit: { name: 'Box', factor: 12 } }),
    );

    const changed = await updateInventoryItem(testDb.db, adminA, created.id, {
      purchaseUnit: { name: 'Carton', factor: 24 },
    });
    expect(changed.purchaseUnit).toEqual({ name: 'Carton', factor: 24 });

    const cleared = await updateInventoryItem(testDb.db, adminA, created.id, {
      purchaseUnit: null,
    });
    expect(cleared.purchaseUnit).toBeNull();
  });

  it('should change the tracking mode and the lead time', async () => {
    const created = await createInventoryItem(testDb.db, adminA, newItem());

    const changed = await updateInventoryItem(testDb.db, adminA, created.id, {
      trackingMode: 'serial',
      leadTimeDays: 7,
    });

    expect(changed).toMatchObject({ trackingMode: 'serial', leadTimeDays: 7 });
  });

  it('should refuse to change the number of variant names while the product has other items', async () => {
    const first = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ optionNames: ['Size'], optionValues: ['M'] }),
    );
    await asSuperuser(
      `insert into sku (business_id, product_id, code, unit, option_values, status)
       select business_id, product_id, 'AO-02', 'cai', '{L}', 'active'
       from sku where id = '${first.id}'`,
    );

    await expect(
      updateInventoryItem(testDb.db, adminA, first.id, {
        optionNames: ['Size', 'Colour'],
      }),
    ).rejects.toMatchObject({
      status: 409,
      reason: 'option_names_in_use',
    });
  });

  it('should allow renaming a variant name, the same count, while the product has other items', async () => {
    const first = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ optionNames: ['Size'], optionValues: ['M'] }),
    );
    await asSuperuser(
      `insert into sku (business_id, product_id, code, unit, option_values, status)
       select business_id, product_id, 'AO-02', 'cai', '{L}', 'active'
       from sku where id = '${first.id}'`,
    );

    const renamed = await updateInventoryItem(testDb.db, adminA, first.id, {
      optionNames: ['Dimension'],
    });

    expect(renamed.optionNames).toEqual(['Dimension']);
  });

  it('should refuse attribute changes from a User', async () => {
    const created = await createInventoryItem(testDb.db, adminA, newItem());

    await expect(
      updateInventoryItem(
        testDb.db,
        { businessId: 'biz-a', userId: 'user-c' },
        created.id,
        {
          trackingMode: 'lot',
        },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('attributes and tenant isolation', () => {
  it('should not show another Business its purchase unit', async () => {
    const created = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ purchaseUnit: { name: 'Box', factor: 12 } }),
    );

    const page = await listInventoryItems(testDb.db, adminB);
    expect(page.items.map(item => item.id)).not.toContain(created.id);

    const rows = await withBusiness(testDb.db, adminB, context =>
      context.tx.execute(
        `select id from sku_purchase_unit where sku_id = '${created.id}'`,
      ),
    );
    expect(rows.rows).toHaveLength(0);
  });
});

describe('updateInventoryItemInputSchema with attributes', () => {
  it('should accept an attribute change on its own', () => {
    expect(
      updateInventoryItemInputSchema.safeParse({ trackingMode: 'lot' }).success,
    ).toBe(true);
  });
});
