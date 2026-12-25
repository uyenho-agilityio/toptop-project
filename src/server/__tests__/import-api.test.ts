// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { member, shop, user } from '../database/tables';
import { importOrdersRoute, previewOrdersRoute } from '../import-api';

// The orders import route (T-37, spec m2-import-entry). The route runs for an account
// that has passed `withAccess('admin')`; here the test calls it with the account id, as
// the route does, and the database is the test one.

vi.mock('../env', () => ({
  getServerEnv: () => ({
    DATABASE_URL: 'postgres://test',
    BUYER_KEY_SECRET: 'k'.repeat(32),
  }),
}));

vi.mock('../database', async importOriginal => ({
  ...(await importOriginal<typeof import('../database')>()),
  createDb: () => testDb.db,
}));

const fixture = readFileSync(
  resolve(
    process.cwd(),
    'src/server/__tests__/fixtures/tiktok-orders.fake.csv',
  ),
  'utf-8',
);

let testDb: TestDb;
let shopA = '';
let shopAInactive = '';

const post = (body: unknown) =>
  new Request('http://localhost/api/imports', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const bodyOf = (shopId: string, text = fixture) => ({
  shopId,
  confirmShop: true,
  fileName: 'orders.csv',
  fileSize: new TextEncoder().encode(text).length,
  text,
});

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values({
    id: 'user-c',
    name: 'User C',
    email: 'user-c@example.com',
  });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  shopAInactive = shops.find(row => row.name === 'A Shopee')!.id;
  await testDb.client.exec(
    `update shop set status = 'inactive' where id = '${shopAInactive}';`,
  );
  await testDb.actAsApp();
});

describe('importOrdersRoute', () => {
  it('should save the file and answer 201 with the counts', async () => {
    const response = await importOrdersRoute('user-a', post(bodyOf(shopA)));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      counts: { total: 3, new: 3, updated: 0, unchanged: 0, notInFile: 0 },
    });
  });

  it('should detect a product file by its header and answer 201 with its counts', async () => {
    const text = [
      'product_id,category,product_name,product_status,sku_id,variation_name,variation_value,price,seller_sku',
      'metric,,,,,,,,',
      'Mã sản phẩm,,,,,,,,',
      'Bắt buộc,,,,,,,,',
      'Gợi ý,,,,,,,,',
      '9801,FAKE category,FAKE product,Trên kệ(1),9837585451,FAKE option,FAKE value,4500000,967796869451',
    ].join('\n');
    const response = await importOrdersRoute(
      'user-a',
      post({ ...bodyOf(shopA, text), fileName: 'products.csv' }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      counts: { total: 1, new: 1, updated: 0, unchanged: 0 },
    });
  });

  it('should answer 400 when the body is not valid', async () => {
    const response = await importOrdersRoute(
      'user-a',
      post({ ...bodyOf(shopA), shopId: 'not-a-shop' }),
    );

    expect(response.status).toBe(400);
  });

  it('should answer 403 to a User who is not an Admin', async () => {
    const response = await importOrdersRoute('user-c', post(bodyOf(shopA)));

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: expect.any(String),
    });
  });

  it('should answer 422 with the problem rows when a row cannot be imported', async () => {
    const text = fixture.replace('Đã vận chuyển', 'Chờ xử lý');
    const response = await importOrdersRoute(
      'user-a',
      post(bodyOf(shopA, text)),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      problems: expect.arrayContaining([
        expect.objectContaining({ row: 3, reason: 'invalidStatus' }),
      ]),
    });
  });

  it('should answer 422 for an inactive shop', async () => {
    const response = await importOrdersRoute(
      'user-a',
      post(bodyOf(shopAInactive)),
    );

    expect(response.status).toBe(422);
  });

  it('should answer 404 for a shop of another Business', async () => {
    const response = await importOrdersRoute('user-b', post(bodyOf(shopA)));

    expect(response.status).toBe(404);
  });
});

describe('previewOrdersRoute', () => {
  it('should answer 200 with the counts and rows, and save nothing', async () => {
    const response = await previewOrdersRoute('user-a', post(bodyOf(shopA)));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      counts: { total: 3, new: 3 },
      rows: expect.arrayContaining([
        expect.objectContaining({ row: 3, change: 'new' }),
      ]),
    });
    const batches = await testDb.db.execute(
      'select count(*)::int as n from import_batch',
    );
    expect(batches.rows[0]).toMatchObject({ n: 0 });
  });

  it('should answer 422 with the row problems of a file it cannot preview', async () => {
    const text = fixture.replace('Đã vận chuyển', 'Chờ xử lý');
    const response = await previewOrdersRoute(
      'user-a',
      post(bodyOf(shopA, text)),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      problems: expect.arrayContaining([
        expect.objectContaining({ row: 3, reason: 'invalidStatus' }),
      ]),
    });
  });

  it('should answer 403 to a User who is not an Admin', async () => {
    const response = await previewOrdersRoute('user-c', post(bodyOf(shopA)));

    expect(response.status).toBe(403);
  });
});
