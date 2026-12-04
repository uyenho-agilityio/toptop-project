// @vitest-environment node
import { eq, getTableColumns } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { listActiveShops } from '../database/queries';
import { withBusiness } from '../database/scope';
import { dataChangeLog, member, shop, user } from '../database/tables';
import {
  createShop,
  loadShops,
  renameShop,
  setShopStatus,
  ShopError,
} from '../shops';

// Manage shops (T-30). The acceptance criteria are proven here: add, rename,
// deactivate and reactivate; shops are never deleted; one platform that cannot
// change and names unique per Business; an inactive shop keeps its data and
// leaves the active list; the shop record holds no connection data.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' };

const shopRows = (scope: typeof adminA) =>
  withBusiness(testDb.db, scope, ({ tx }) => tx.select().from(shop));

const changeRows = () =>
  withBusiness(testDb.db, adminA, ({ tx }) => tx.select().from(dataChangeLog));

const idOfShop = async (name: string) => {
  const row = (await shopRows(adminA)).find(item => item.name === name);
  if (!row) throw new Error(`seed shop ${name} not found`);
  return row.id;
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
    truncate data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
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
  await testDb.actAsApp();
});

describe('createShop', () => {
  it('should add an active shop with its platform and the manual entry source', async () => {
    const created = await createShop(testDb.db, adminA, {
      name: 'Hoa Mai Shopee',
      platform: 'shopee',
    });

    expect(created).toMatchObject({
      name: 'Hoa Mai Shopee',
      platform: 'shopee',
      status: 'active',
    });
    const row = (await shopRows(adminA)).find(item => item.id === created.id);
    expect(row?.sourceCode).toBe('manual_entry');
  });

  it('should log the new shop in the change log', async () => {
    const created = await createShop(testDb.db, adminA, {
      name: 'Hoa Mai Shopee',
      platform: 'shopee',
    });

    const entry = (await changeRows()).find(
      item => item.action === 'shop.created',
    );
    expect(entry).toMatchObject({
      recordType: 'shop',
      recordId: created.id,
      after: { name: 'Hoa Mai Shopee', platform: 'shopee', status: 'active' },
    });
  });

  it('should refuse a name already used in the same Business, ignoring case and surrounding spaces', async () => {
    await expect(
      createShop(testDb.db, adminA, {
        name: '  a tiktok ',
        platform: 'tiktok_shop',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should allow the same name in another Business', async () => {
    await expect(
      createShop(testDb.db, adminB, {
        name: 'A TikTok',
        platform: 'tiktok_shop',
      }),
    ).resolves.toMatchObject({ name: 'A TikTok' });
  });

  it('should refuse a User, who cannot manage shops (403)', async () => {
    await expect(
      createShop(testDb.db, userC, { name: 'Hoa Mai', platform: 'shopee' }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('renameShop', () => {
  it('should change the name and log the name before and after', async () => {
    const id = await idOfShop('A Shopee');

    const renamed = await renameShop(testDb.db, adminA, id, 'A Shopee Main');

    expect(renamed).toMatchObject({
      id,
      name: 'A Shopee Main',
      platform: 'shopee',
    });
    const entry = (await changeRows()).find(
      item => item.action === 'shop.renamed',
    );
    expect(entry).toMatchObject({
      recordId: id,
      before: { name: 'A Shopee' },
      after: { name: 'A Shopee Main' },
    });
  });

  it('should refuse a name another shop of the Business already has', async () => {
    const id = await idOfShop('A Shopee');

    await expect(
      renameShop(testDb.db, adminA, id, 'a TIKTOK'),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should allow a shop to change only the case of its own name', async () => {
    const id = await idOfShop('A Shopee');

    await expect(
      renameShop(testDb.db, adminA, id, 'a shopee'),
    ).resolves.toMatchObject({ name: 'a shopee' });
  });

  it('should answer 404 for a shop of another Business, and change nothing', async () => {
    const [otherShop] = await shopRows(adminB);
    const otherId = otherShop.id;

    const attempt = renameShop(testDb.db, adminA, otherId, 'Stolen');
    await expect(attempt).rejects.toBeInstanceOf(ShopError);
    await expect(attempt).rejects.toMatchObject({ status: 404 });
    const [row] = await shopRows(adminB);
    expect(row.name).toBe('B TikTok');
  });
});

describe('setShopStatus', () => {
  it('should deactivate and then reactivate a shop, logging each change', async () => {
    const id = await idOfShop('A TikTok');

    const off = await setShopStatus(testDb.db, adminA, id, 'inactive');
    const on = await setShopStatus(testDb.db, adminA, id, 'active');

    expect(off.status).toBe('inactive');
    expect(on.status).toBe('active');
    const actions = (await changeRows()).map(item => item.action);
    expect(actions).toEqual(
      expect.arrayContaining(['shop.deactivated', 'shop.reactivated']),
    );
  });

  it('should log nothing when the status does not change', async () => {
    const id = await idOfShop('A TikTok');

    await setShopStatus(testDb.db, adminA, id, 'active');

    const actions = (await changeRows()).map(item => item.action);
    expect(actions).not.toContain('shop.deactivated');
    expect(actions).not.toContain('shop.reactivated');
  });

  it('should keep the shop row and its data when it is deactivated', async () => {
    const id = await idOfShop('A Shopee');

    await setShopStatus(testDb.db, adminA, id, 'inactive');

    const row = (await shopRows(adminA)).find(item => item.id === id);
    expect(row).toMatchObject({
      name: 'A Shopee',
      platformCode: 'shopee',
      status: 'inactive',
    });
  });
});

describe('shops are never deleted', () => {
  it('should refuse a delete of a shop by the app role', async () => {
    const id = await idOfShop('A Shopee');

    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx.delete(shop).where(eq(shop.id, id)),
      ),
    ).rejects.toThrow();
    expect((await shopRows(adminA)).some(item => item.id === id)).toBe(true);
  });
});

describe('platform of a shop', () => {
  it('should refuse a change of platform at the database, even by a direct update', async () => {
    const id = await idOfShop('A Shopee');

    await expect(
      withBusiness(testDb.db, adminA, ({ tx }) =>
        tx
          .update(shop)
          .set({ platformCode: 'tiktok_shop' })
          .where(eq(shop.id, id)),
      ),
    ).rejects.toThrow(/platform/i);
  });
});

describe('the database refuses duplicate names and bad lengths', () => {
  it('should refuse a second shop whose name differs only by case or spaces', async () => {
    await expect(
      testDb.db.insert(shop).values({
        businessId: 'biz-a',
        name: ' a TIKTOK ',
        platformCode: 'tiktok_shop',
        sourceCode: 'manual_entry',
      }),
    ).rejects.toThrow();
  });

  it('should refuse a name longer than 80 characters', async () => {
    await expect(
      testDb.db.insert(shop).values({
        businessId: 'biz-a',
        name: 'x'.repeat(81),
        platformCode: 'shopee',
        sourceCode: 'manual_entry',
      }),
    ).rejects.toThrow();
  });
});

describe('listActiveShops', () => {
  it('should leave out an inactive shop while its row stays (criterion 3)', async () => {
    const id = await idOfShop('A Shopee');
    await setShopStatus(testDb.db, adminA, id, 'inactive');

    const active = await withBusiness(testDb.db, adminA, listActiveShops);

    expect(active.map(item => item.name)).toEqual(['A TikTok']);
    expect((await shopRows(adminA)).map(item => item.name)).toContain(
      'A Shopee',
    );
  });
});

describe('the shop record stays apart from the connection (criterion 4)', () => {
  it('should hold only shop fields, with no token or connection data', () => {
    expect(Object.keys(getTableColumns(shop)).sort()).toEqual(
      [
        'businessId',
        'createdAt',
        'id',
        'name',
        'platformCode',
        'sourceCode',
        'status',
        'updatedAt',
      ].sort(),
    );
  });
});

describe('loadShops', () => {
  it('should list the shops of the Business, active and inactive', async () => {
    const id = await idOfShop('A Shopee');
    await setShopStatus(testDb.db, adminA, id, 'inactive');

    const shops = await loadShops(testDb.db, adminA);

    expect(shops.map(item => item.name).sort()).toEqual([
      'A Shopee',
      'A TikTok',
    ]);
  });
});
