// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { manualEntryInputSchema } from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  dataChangeLog,
  member,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import { createManualEntry, updateManualOrder } from '../manual-entry';

// Editing a hand-entered order's status and outcome (spec m4-sales.md, Q-OUT-4, Q6 and
// Q3 of the T-139 design). Only Admins; imported orders change only through their file.

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const memberC = { businessId: 'biz-a', userId: 'user-c' };

let testDb: TestDb;
let shopA = '';

const createOrder = (platformOrderId: string, status: string) =>
  createManualEntry(
    testDb.db,
    adminA,
    manualEntryInputSchema.parse({
      recordType: 'order',
      shopId: shopA,
      entry: {
        platformOrderId,
        orderTime: '2026-12-02 10:30',
        status,
        buyerNote: '',
        lines: [
          {
            sku: 'AO-01',
            productName: 'Ao so mi',
            quantity: '1',
            unitPrice: '150.000',
            discount: '',
          },
        ],
      },
    }),
  );

const orderIdOf = async (platformOrderId: string) => {
  await testDb.client.exec('reset role;');
  const [row] = await testDb.db
    .select({ id: salesOrder.id })
    .from(salesOrder)
    .where(eq(salesOrder.platformOrderId, platformOrderId));
  await testDb.actAsApp();
  return row.id;
};

const storedOrder = (orderId: string) =>
  withBusiness(testDb.db, adminA, async ({ tx }) => {
    const [row] = await tx
      .select()
      .from(salesOrder)
      .where(eq(salesOrder.id, orderId));
    return row;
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
    truncate order_line, sales_order, import_batch, data_change_log, member_permission, invitation, rate_limit, member, session, organization, "user" cascade;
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
  const shops = await testDb.db.select().from(shop);
  shopA = shops.find(row => row.name === 'A TikTok')!.id;
  await testDb.actAsApp();
});

describe('updateManualOrder', () => {
  it('should change the outcome of a cancelled hand-entered order and log it', async () => {
    await createOrder('580300', 'cancelled');
    const orderId = await orderIdOf('580300');

    await updateManualOrder(testDb.db, adminA, {
      orderId,
      status: 'cancelled',
      outcome: 'seller_cancel',
    });

    expect((await storedOrder(orderId)).outcome).toBe('seller_cancel');
    const logs = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(logs.map(log => log.action)).toContain('manual_order.updated');
  });

  it('should set the outcome to valid when the status moves to completed (Q6)', async () => {
    await createOrder('580301', 'cancelled');
    const orderId = await orderIdOf('580301');

    await updateManualOrder(testDb.db, adminA, {
      orderId,
      status: 'completed',
    });

    expect((await storedOrder(orderId)).outcome).toBe('valid');
  });

  it('should make a cancelled order without a chosen outcome unclassified', async () => {
    await createOrder('580302', 'completed');
    const orderId = await orderIdOf('580302');

    await updateManualOrder(testDb.db, adminA, {
      orderId,
      status: 'cancelled',
    });

    expect((await storedOrder(orderId)).outcome).toBe('unclassified');
  });

  it('should refuse an order that came from a file (409)', async () => {
    const orderId = await insertImportedOrder('580303');

    await expect(
      updateManualOrder(testDb.db, adminA, {
        orderId,
        status: 'cancelled',
        outcome: 'buyer_cancel',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should refuse an order of another Business and leave it unchanged (404)', async () => {
    const shopB = await withBusiness(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      async ({ tx }) => {
        const [row] = await tx
          .select({ id: shop.id })
          .from(shop)
          .where(eq(shop.businessId, 'biz-b'));
        return row;
      },
    );
    const orderB = await withBusiness(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      async ({ tx }) => {
        const [row] = await tx
          .insert(salesOrder)
          .values({
            businessId: 'biz-b',
            shopId: shopB.id,
            platformOrderId: 'B-580305',
            orderTime: new Date('2026-12-02T03:30:00Z'),
            status: 'completed',
            sourceCode: 'manual_entry',
            outcome: 'valid',
          })
          .returning({ id: salesOrder.id });
        return row;
      },
    );

    await expect(
      updateManualOrder(testDb.db, adminA, {
        orderId: orderB.id,
        status: 'cancelled',
        outcome: 'buyer_cancel',
      }),
    ).rejects.toMatchObject({ status: 404 });
    const unchanged = await withBusiness(
      testDb.db,
      { businessId: 'biz-b', userId: 'user-b' },
      async ({ tx }) => {
        const [row] = await tx
          .select()
          .from(salesOrder)
          .where(eq(salesOrder.id, orderB.id));
        return row;
      },
    );
    expect(unchanged).toMatchObject({ status: 'completed', outcome: 'valid' });
  });

  it('should refuse a member without Admin permission (403)', async () => {
    await createOrder('580304', 'completed');
    const orderId = await orderIdOf('580304');

    await expect(
      updateManualOrder(testDb.db, memberC, { orderId, status: 'completed' }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

// An order from a file, inserted as the owner (the file path is not part of this test).
const insertImportedOrder = async (platformOrderId: string) => {
  await testDb.client.exec('reset role;');
  const [row] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: shopA,
      platformOrderId,
      orderTime: new Date('2026-12-02T03:30:00Z'),
      status: 'cancelled',
      sourceCode: 'import_file',
      outcome: 'unclassified',
    })
    .returning({ id: salesOrder.id });
  await testDb.actAsApp();
  return row.id;
};
