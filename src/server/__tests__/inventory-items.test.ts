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
import {
  dataChangeLog,
  member,
  memberPermission,
  productCategory,
  sku,
  user,
} from '../database/tables';
import {
  createInventoryItem,
  InventoryItemError,
  listInventoryItems,
  updateInventoryItem,
} from '../inventory-items';
import { ModuleAccessError } from '../module-access';
import { splitStockIntoLots } from '../lots';
import { postManualMovement } from '../stock-movements';

// Inventory items (T-64, spec m3-catalog, Q-CAT-1 to Q-CAT-6, Q-PERM-1). Every test
// runs as the app role, so RLS is in force, as in production.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' };
const userD = { businessId: 'biz-a', userId: 'user-d' };

const newItem = (overrides: Record<string, unknown> = {}) =>
  createInventoryItemInputSchema.parse({
    name: 'Ao so mi',
    unit: 'cai',
    ...overrides,
  });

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
  // Reset the tenant data and seed as the superuser, which bypasses RLS.
  await testDb.client.exec(`
    reset role;
    truncate sku, product, product_category, data_change_log, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-c', name: 'User C', email: 'user-c@example.com' },
    { id: 'user-d', name: 'User D', email: 'user-d@example.com' },
  ]);
  await testDb.db.insert(member).values([
    { id: 'member-c', organizationId: 'biz-a', userId: 'user-c', role: 'user' },
    { id: 'member-d', organizationId: 'biz-a', userId: 'user-d', role: 'user' },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'inventory',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

describe('createInventoryItem', () => {
  it('should create the product and one active item with a generated code when none is typed', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ sellingPrice: 150000 }),
    );

    expect(item).toMatchObject({
      name: 'Ao so mi',
      unit: 'cai',
      status: 'active',
      sellingPrice: 150000,
      categoryName: null,
      variant: null,
      stock: null,
      openingStockEntered: false,
    });
    expect(item.code).toMatch(/^SKU-[A-Z2-9]{8}$/);
  });

  it('should write one change-log entry for the new item in the same transaction', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );

    const entries = await withBusiness(testDb.db, adminA, context =>
      context.tx.select().from(dataChangeLog),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: 'inventory_item.created',
      recordType: 'inventory_item',
      recordId: item.id,
      actorUserId: 'user-a',
    });
  });

  it('should refuse a code already used in the Business, ignoring case and spaces', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));

    await expect(
      createInventoryItem(testDb.db, adminA, newItem({ code: ' ao-01 ' })),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should allow the same code in another Business (Q-CAT-4 is per Business)', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));

    await expect(
      createInventoryItem(testDb.db, adminB, newItem({ code: 'AO-01' })),
    ).resolves.toMatchObject({ code: 'AO-01' });
  });

  it('should create a category once and reuse it for the next item, ignoring case', async () => {
    const first = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ category: 'Ao', code: 'AO-01' }),
    );
    const second = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ category: ' ao ', code: 'AO-02' }),
    );

    expect(first.categoryName).toBe('Ao');
    expect(second.categoryId).toBe(first.categoryId);
    const categories = await withBusiness(testDb.db, adminA, context =>
      context.tx.select().from(productCategory),
    );
    expect(categories).toHaveLength(1);
  });

  it('should refuse a User, who may not add items (API check)', async () => {
    await expect(
      createInventoryItem(testDb.db, userC, newItem({ code: 'AO-01' })),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});

describe('updateInventoryItem', () => {
  it('should change the price and the unit and log only the changed fields', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );

    const updated = await updateInventoryItem(
      testDb.db,
      adminA,
      item.id,
      updateInventoryItemInputSchema.parse({
        sellingPrice: 200000,
        unit: 'bo',
      }),
    );

    expect(updated).toMatchObject({ sellingPrice: 200000, unit: 'bo' });
    const entries = await withBusiness(testDb.db, adminA, context =>
      context.tx.select().from(dataChangeLog),
    );
    const edit = entries.find(
      entry => entry.action === 'inventory_item.updated',
    );
    expect(edit?.before).toEqual({ unit: 'cai', sellingPrice: null });
    expect(edit?.after).toEqual({ unit: 'bo', sellingPrice: 200000 });
  });

  it('should deactivate an item and keep its row in the list (never deleted, Q-CAT-6)', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );

    const updated = await updateInventoryItem(testDb.db, adminA, item.id, {
      status: 'inactive',
    });

    expect(updated.status).toBe('inactive');
    const page = await listInventoryItems(testDb.db, adminA);
    expect(page.items.map(row => row.id)).toEqual([item.id]);
    const entries = await withBusiness(testDb.db, adminA, context =>
      context.tx.select().from(dataChangeLog),
    );
    expect(entries.map(entry => entry.action)).toContain(
      'inventory_item.deactivated',
    );
  });

  it('should reactivate a deactivated item and log the reactivation', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );
    await updateInventoryItem(testDb.db, adminA, item.id, {
      status: 'inactive',
    });

    const updated = await updateInventoryItem(testDb.db, adminA, item.id, {
      status: 'active',
    });

    expect(updated.status).toBe('active');
    const entries = await withBusiness(testDb.db, adminA, context =>
      context.tx.select().from(dataChangeLog),
    );
    expect(entries.map(entry => entry.action)).toContain(
      'inventory_item.reactivated',
    );
  });

  it('should refuse to move an item onto a code another item uses', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));
    const second = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-02' }),
    );

    await expect(
      updateInventoryItem(testDb.db, adminA, second.id, { code: 'ao-01' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse an item id from another Business as not found', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminB,
      newItem({ code: 'B-01' }),
    );

    await expect(
      updateInventoryItem(testDb.db, adminA, item.id, { status: 'inactive' }),
    ).rejects.toBeInstanceOf(InventoryItemError);
  });

  it('should keep a pending item pending when only its price changes', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );
    await asSuperuser(
      `update sku set status = 'draft' where id = '${item.id}'`,
    );

    const updated = await updateInventoryItem(testDb.db, adminA, item.id, {
      sellingPrice: 5,
    });

    expect(updated.status).toBe('draft');
  });
});

describe('listInventoryItems', () => {
  beforeEach(async () => {
    await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ name: 'Ao so mi', code: 'AO-01', category: 'Ao' }),
    );
    await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ name: 'Quan jean', code: 'QJ-01' }),
    );
    await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ name: 'Giam 50% sale', code: 'GS-50' }),
    );
    await createInventoryItem(
      testDb.db,
      adminB,
      newItem({ name: 'Ao cua Business B', code: 'B-AO' }),
    );
  });

  it('should list only the items of the caller’s Business, by name', async () => {
    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.items.map(row => row.name)).toEqual([
      'Ao so mi',
      'Giam 50% sale',
      'Quan jean',
    ]);
  });

  it('should search by name or by code, and a % in the search is a plain character', async () => {
    const byName = await listInventoryItems(testDb.db, adminA, { q: 'quan' });
    const byCode = await listInventoryItems(testDb.db, adminA, { q: 'qj-0' });
    const literal = await listInventoryItems(testDb.db, adminA, { q: '50%' });

    expect(byName.items.map(row => row.code)).toEqual(['QJ-01']);
    expect(byCode.items.map(row => row.code)).toEqual(['QJ-01']);
    expect(literal.items.map(row => row.code)).toEqual(['GS-50']);
  });

  it('should filter by category, with "none" for items without one', async () => {
    const categoryId = (await listInventoryItems(testDb.db, adminA)).items.find(
      row => row.code === 'AO-01',
    )?.categoryId;

    const inCategory = await listInventoryItems(testDb.db, adminA, {
      category: categoryId ?? undefined,
    });
    const uncategorised = await listInventoryItems(testDb.db, adminA, {
      category: 'none',
    });

    expect(inCategory.items.map(row => row.code)).toEqual(['AO-01']);
    expect(uncategorised.items.map(row => row.code)).toEqual([
      'GS-50',
      'QJ-01',
    ]);
  });

  it('should filter by status and by the pending confirmation flag', async () => {
    const [first] = (await listInventoryItems(testDb.db, adminA)).items;
    await updateInventoryItem(testDb.db, adminA, first.id, {
      status: 'inactive',
    });
    await asSuperuser(`update sku set status = 'draft' where code = 'QJ-01'`);

    const inactive = await listInventoryItems(testDb.db, adminA, {
      status: 'inactive',
    });
    const pending = await listInventoryItems(testDb.db, adminA, {
      pending: true,
    });

    expect(inactive.items.map(row => row.code)).toEqual(['AO-01']);
    expect(pending.items.map(row => row.code)).toEqual(['QJ-01']);
  });

  it('should keep only the items with no opening stock for "opening stock not entered"', async () => {
    const [counted] = (await listInventoryItems(testDb.db, adminA)).items;
    // Seeded as the superuser: a stock count on one item means its opening stock is entered.
    await asSuperuser(`
      insert into stock_location (business_id, name, is_default) values ('biz-a', 'Default', true);
      insert into stock_movement (business_id, sku_id, location_id, movement_type, quantity, effective_date, created_by)
        values ('biz-a', '${counted.id}', (select id from stock_location where business_id = 'biz-a'), 'count', 4, '2026-12-01', 'user-a');
    `);

    const page = await listInventoryItems(testDb.db, adminA, { noStock: true });

    expect(page.items).toHaveLength(2);
    expect(page.items.map(row => row.id)).not.toContain(counted.id);
  });

  it('should show the stock of a counted item, and the amount sold beyond stock as a warning', async () => {
    const [item] = (await listInventoryItems(testDb.db, adminA)).items;
    // A count of 4, then a sale of 6: the ledger is -2, shown as 0 with 2 beyond stock.
    await asSuperuser(`
      insert into stock_location (business_id, name, is_default) values ('biz-a', 'Default', true);
      insert into stock_movement (business_id, sku_id, location_id, movement_type, quantity, effective_date, created_by)
        values ('biz-a', '${item.id}', (select id from stock_location where business_id = 'biz-a'), 'count', 4, '2026-12-01', 'user-a'),
               ('biz-a', '${item.id}', (select id from stock_location where business_id = 'biz-a'), 'sale', -6, '2026-12-02', 'user-a');
    `);

    const page = await listInventoryItems(testDb.db, adminA);
    const row = page.items.find(line => line.id === item.id);

    expect(row?.openingStockEntered).toBe(true);
    expect(row?.stock).toBe(0);
    expect(row?.beyondStock).toBe(2);
  });

  it('should give a User with the Inventory permission the list and never purchase money', async () => {
    const page = await listInventoryItems(testDb.db, userC);

    expect(page.items).toHaveLength(3);
    for (const row of page.items) {
      expect(row).not.toHaveProperty('purchasePrice');
      expect(row).not.toHaveProperty('unitCost');
      expect(row).not.toHaveProperty('stockValue');
    }
  });

  it('should refuse a User with no Inventory permission', async () => {
    await expect(listInventoryItems(testDb.db, userD)).rejects.toBeInstanceOf(
      InventoryItemError,
    );
  });

  it('should hide the rows of another Business even from a raw query as the app role', async () => {
    const rows = await withBusiness(testDb.db, adminA, context =>
      context.tx.select({ code: sku.code }).from(sku).orderBy(sku.code),
    );

    expect(rows.map(row => row.code)).toEqual(['AO-01', 'GS-50', 'QJ-01']);
  });

  it('should list categories with the items, for the filter', async () => {
    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.categories.map(category => category.name)).toEqual(['Ao']);
  });
});

describe('row isolation', () => {
  it('should show no item when no Business is set (RLS, Q-FND-2)', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));

    const rowsWithoutBusiness = await testDb.db.select().from(sku);

    expect(rowsWithoutBusiness).toEqual([]);
  });
});

describe('updateInventoryItem tracking mode with stock (T-67)', () => {
  const stockedItem = async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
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

  it('should refuse lot tracking while the stock on hand is not split into lots', async () => {
    const item = await stockedItem();

    await expect(
      updateInventoryItem(testDb.db, adminA, item.id, { trackingMode: 'lot' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should allow lot tracking once the stock on hand is split into lots', async () => {
    const item = await stockedItem();
    await splitStockIntoLots(testDb.db, adminA, item.id, [
      { lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 10 },
    ]);

    const updated = await updateInventoryItem(testDb.db, adminA, item.id, {
      trackingMode: 'lot',
    });

    expect(updated.trackingMode).toBe('lot');
  });

  it('should refuse serial tracking while the item has stock on hand', async () => {
    const item = await stockedItem();

    await expect(
      updateInventoryItem(testDb.db, adminA, item.id, {
        trackingMode: 'serial',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('updateInventoryItem tracking mode by a User (T-67)', () => {
  it('should refuse a tracking mode change by a User who cannot edit items', async () => {
    const item = await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01' }),
    );

    await expect(
      updateInventoryItem(testDb.db, userC, item.id, { trackingMode: 'lot' }),
    ).rejects.toBeInstanceOf(Error);
    const stored = await listInventoryItems(testDb.db, adminA);
    expect(stored.items[0].trackingMode).toBe('quantity');
  });
});

describe('listInventoryItems variant flag', () => {
  it('should report no variants when no product has a variant name', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));

    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.hasVariants).toBe(false);
  });

  it('should report variants once a product has a variant name', async () => {
    await createInventoryItem(
      testDb.db,
      adminA,
      newItem({
        code: 'AO-01',
        optionNames: ['Mau'],
        optionValues: ['Do'],
      }),
    );

    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.hasVariants).toBe(true);
  });
});

describe('listInventoryItems category flag', () => {
  it('should report no categories when no item has one', async () => {
    await createInventoryItem(testDb.db, adminA, newItem({ code: 'AO-01' }));

    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.hasCategories).toBe(false);
  });

  it('should report categories once an item has one', async () => {
    await createInventoryItem(
      testDb.db,
      adminA,
      newItem({ code: 'AO-01', category: 'Ao' }),
    );

    const page = await listInventoryItems(testDb.db, adminA);

    expect(page.hasCategories).toBe(true);
  });
});
