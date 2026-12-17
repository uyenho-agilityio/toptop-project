// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { orderLine, salesOrder, shop } from '../database/tables';

// The backfill in migrations/0042_t55_creator_handle.sql copies the Creator Handle of each
// file order's first line into sales_order.creator_handle (T-55, design.md). Blank cells
// become null; a hand-entered order has no raw and stays null. Expected values are written
// by hand. Fake data only.

const FIXTURES = [
  {
    name: 'creator handle with spaces around it',
    raw: { 'Creator Handle': '  nguoi_sang_tao  ' },
    expected: 'nguoi_sang_tao',
  },
  {
    name: 'shop own handle is kept as written',
    raw: { 'Creator Handle': 'Shop Mau' },
    expected: 'Shop Mau',
  },
  {
    name: 'blank cell filled with a tab',
    raw: { 'Creator Handle': '\t' },
    expected: null,
  },
  {
    name: 'file order with no creator handle value',
    raw: {},
    expected: null,
  },
  {
    name: 'manual order with no raw',
    raw: undefined,
    expected: null,
  },
];

let testDb: TestDb;

// Reads the backfill block between the markers in the migration file, so the test runs the
// SQL that ships, not a copy of it.
const backfillSql = () => {
  const file = readFileSync(
    resolve(process.cwd(), 'migrations/0042_t55_creator_handle.sql'),
    'utf8',
  );
  const start = file.indexOf('-- backfill: start');
  const end = file.indexOf('-- backfill: end');
  return file.slice(start, end);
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
    truncate sales_order, order_line, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
});

describe('creator handle backfill', () => {
  it('should copy the trimmed creator handle of each file order and leave blanks null', async () => {
    const shopA = (await testDb.db.select().from(shop)).find(
      s => s.businessId === 'biz-a',
    )!.id;

    const orderIds: string[] = [];
    for (const [index, fixture] of FIXTURES.entries()) {
      const [order] = await testDb.db
        .insert(salesOrder)
        .values({
          businessId: 'biz-a',
          shopId: shopA,
          platformOrderId: `FAKE-HANDLE-${index}`,
          orderTime: new Date('2026-12-01T02:00:00Z'),
          status: 'completed',
          sourceCode: fixture.raw ? 'import_file' : 'manual_entry',
          outcome: 'valid',
        })
        .returning({ id: salesOrder.id });
      orderIds.push(order.id);
      if (fixture.raw) {
        await testDb.db.insert(orderLine).values({
          businessId: 'biz-a',
          salesOrderId: order.id,
          lineNo: 1,
          sku: `FAKE-SKU-${index}`,
          quantity: 1,
          unitPrice: 100000,
          sourceCode: 'import_file',
          raw: fixture.raw,
        });
      }
    }

    // Run as the owner, as the migration does.
    await testDb.client.exec(backfillSql());

    for (const [index, fixture] of FIXTURES.entries()) {
      const [stored] = await testDb.db
        .select()
        .from(salesOrder)
        .where(eq(salesOrder.id, orderIds[index]));
      expect(stored.creatorHandle, fixture.name).toBe(fixture.expected);
    }
  });
});
