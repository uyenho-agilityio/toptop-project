// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  claim,
  dataChangeLog,
  member,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import { markClaimed, unmarkClaimed } from '../claim-mark';

// The Admin's claimed mark (T-143, spec Q-CLM-3). Only an Admin marks or unmarks; each change is
// logged; marking twice keeps one claim and one log entry. Fake data only.

let testDb: TestDb;
const orderIds: Record<string, string> = {};

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const salesA = { businessId: 'biz-a', userId: 'user-c' };

beforeAll(async () => {
  testDb = await createTestDb();
}, 30_000);

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate claim, order_line, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db
    .insert(user)
    .values({ id: 'user-c', name: 'Sales C', email: 'sales-c@example.com' });
  await testDb.db.insert(member).values({
    id: 'member-c',
    organizationId: 'biz-a',
    userId: 'user-c',
    role: 'user',
  });
  const shopA = (await testDb.db.select().from(shop)).find(
    s => s.businessId === 'biz-a',
  )!;
  const [returned] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: shopA.id,
      platformOrderId: 'FAKE-MARK-1',
      orderTime: new Date('2026-12-01T02:00:00Z'),
      status: 'returned',
      outcome: 'return_refund',
      sourceCode: 'import_file',
    })
    .returning();
  orderIds['A'] = returned.id;
  const [valid] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: shopA.id,
      platformOrderId: 'FAKE-MARK-2',
      orderTime: new Date('2026-12-01T02:00:00Z'),
      status: 'completed',
      outcome: 'valid',
      sourceCode: 'import_file',
    })
    .returning();
  orderIds['valid'] = valid.id;
  await testDb.actAsApp();
});

describe('markClaimed', () => {
  it('should mark a return as claimed with the Admin and the server time', async () => {
    const before = Date.now();
    await markClaimed(testDb.db, adminA, orderIds['A'], 'Filed in chat');

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(claim),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      salesOrderId: orderIds['A'],
      claimedBy: 'user-a',
      note: 'Filed in chat',
    });
    expect(rows[0].claimedAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('should log the mark once, and keep one claim when marked twice', async () => {
    await markClaimed(testDb.db, adminA, orderIds['A'], null);
    await markClaimed(testDb.db, adminA, orderIds['A'], null);

    const logs = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(logs).toEqual([
      expect.objectContaining({
        action: 'claim.mark',
        recordType: 'claim',
        recordId: orderIds['A'],
      }),
    ]);
  });

  it('should refuse an order that is not a return or failed delivery', async () => {
    await expect(
      markClaimed(testDb.db, adminA, orderIds['valid'], null),
    ).rejects.toThrow();
  });

  it('should refuse a mark by a User who is not an Admin', async () => {
    await expect(
      markClaimed(testDb.db, salesA, orderIds['A'], null),
    ).rejects.toThrow();
  });
});

describe('unmarkClaimed', () => {
  it('should remove the claim and log the unmark', async () => {
    await markClaimed(testDb.db, adminA, orderIds['A'], null);
    await unmarkClaimed(testDb.db, adminA, orderIds['A']);

    const rows = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(claim),
    );
    const logs = await withBusiness(testDb.db, adminA, ({ tx }) =>
      tx.select().from(dataChangeLog),
    );
    expect(rows).toEqual([]);
    expect(logs.map(log => log.action)).toEqual(['claim.mark', 'claim.unmark']);
  });
});
