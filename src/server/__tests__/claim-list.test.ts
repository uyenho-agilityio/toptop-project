// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import {
  claim,
  claimWindow,
  member,
  memberPermission,
  orderLine,
  salesOrder,
  shop,
  user,
} from '../database/tables';
import { eq } from 'drizzle-orm';
import type { ClaimListSearch } from '@/schemas';
import { ClaimListForbiddenError, loadClaimListPage } from '../claim-list-api';

// The claim list (T-143, spec m4-sales Q-CLM-1, Q-CLM-8). Only return/refund and failed-delivery
// orders, sorted by the nearest deadline, sliced on the server. Tabs: Needs your action (claimable
// with under 48 hours left), Claimable (not claimed, overdue included and labelled), Claimed.
// Expected values are worked out by hand. Fake data only.

let testDb: TestDb;
const orderIds: Record<string, string> = {};

const NOW = new Date('2026-12-20T00:00:00+07:00');
const salesA = { businessId: 'biz-a', userId: 'user-sales' };
const noneA = { businessId: 'biz-a', userId: 'user-none' };

const query = (overrides: Partial<ClaimListSearch> = {}): ClaimListSearch => ({
  tab: 'claimable',
  kind: 'all',
  payment: 'all',
  platform: undefined,
  q: '',
  from: undefined,
  to: undefined,
  page: 1,
  pageSize: 20,
  ...overrides,
});

const shopOf = async (businessId: string) =>
  (await testDb.db.select().from(shop)).find(s => s.businessId === businessId)!;

// One order with one line; `cancelledAt` is the file's Cancelled Time (or null: order time used).
const insertOrder = async (
  platformOrderId: string,
  values: {
    outcome: 'return_refund' | 'failed_delivery' | 'buyer_cancel';
    cancelledAt: string | null;
    paymentMethod?: string;
  },
) => {
  const shopRow = await shopOf('biz-a');
  const [order] = await testDb.db
    .insert(salesOrder)
    .values({
      businessId: 'biz-a',
      shopId: shopRow.id,
      platformOrderId,
      orderTime: new Date('2026-12-01T02:00:00+07:00'),
      status: values.outcome === 'failed_delivery' ? 'cancelled' : 'returned',
      outcome: values.outcome,
      cancelReason: 'lý do mẫu',
      paymentMethod: values.paymentMethod ?? 'cod',
      sourceCode: 'import_file',
    })
    .returning();
  await testDb.db.insert(orderLine).values({
    businessId: 'biz-a',
    salesOrderId: order.id,
    lineNo: 1,
    sku: 'FAKE-SKU-1',
    productName: 'Sản phẩm mẫu',
    quantity: 2,
    unitPrice: 100000,
    discount: 10000,
    sourceCode: 'import_file',
    raw: values.cancelledAt ? { 'Cancelled Time': values.cancelledAt } : {},
  });
  return order;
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
    truncate claim, claim_window, order_line, sales_order, data_change_log, member_permission, invitation, rate_limit, member, session, shop, organization, "user" cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-sales', name: 'Sales', email: 'sales@example.com' },
    { id: 'user-none', name: 'None', email: 'none@example.com' },
  ]);
  await testDb.db.insert(member).values([
    {
      id: 'member-sales',
      organizationId: 'biz-a',
      userId: 'user-sales',
      role: 'user',
    },
    {
      id: 'member-none',
      organizationId: 'biz-a',
      userId: 'user-none',
      role: 'user',
    },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-sales',
    moduleCode: 'sales',
    levelCode: 'view',
  });
  // Deadlines at NOW (20 Dec 00:00): C left 6 h, A left 18 h, B overdue by 24 h (24 h window).
  await insertOrder('FAKE-CLM-A', {
    outcome: 'return_refund',
    cancelledAt: '2026-12-19 18:00:00',
  });
  await insertOrder('FAKE-CLM-B', {
    outcome: 'failed_delivery',
    cancelledAt: '2026-12-18 00:00:00',
  });
  orderIds['FAKE-CLM-C'] = (
    await insertOrder('FAKE-CLM-C', {
      outcome: 'return_refund',
      cancelledAt: '2026-12-19 06:00:00',
    })
  ).id;
  await insertOrder('FAKE-OTHER', {
    outcome: 'buyer_cancel',
    cancelledAt: null,
  });
  await testDb.db.insert(claimWindow).values({
    businessId: 'biz-a',
    platformCode: 'tiktok_shop',
    hours: 24,
  });
  await testDb.actAsApp();
});

const idsOf = (rows: { platformOrderId: string }[]) =>
  rows.map(row => row.platformOrderId);

describe('loadClaimListPage', () => {
  it('should list only return/refund and failed-delivery orders', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'claimable' }),
      NOW,
    );

    expect(page.total).toBe(3);
    expect(idsOf(page.rows)).not.toContain('FAKE-OTHER');
  });

  it('should sort the Claimable tab by the nearest deadline, overdue first', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'claimable' }),
      NOW,
    );

    expect(idsOf(page.rows)).toEqual([
      'FAKE-CLM-B',
      'FAKE-CLM-C',
      'FAKE-CLM-A',
    ]);
  });

  it('should label an overdue order and give its hours left', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'claimable' }),
      NOW,
    );

    const overdue = page.rows.find(
      row => row.platformOrderId === 'FAKE-CLM-B',
    )!;
    expect(overdue.hoursLeft).toBe(-24);
    expect(overdue.overdue).toBe(true);
    expect(overdue.estimate).toBe(true);
  });

  it('should show under 2 days left on Needs your action, not overdue ones', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'needs_action' }),
      NOW,
    );

    expect(idsOf(page.rows)).toEqual(['FAKE-CLM-C', 'FAKE-CLM-A']);
  });

  it('should show a claimed order only on the Claimed tab, with its claim date', async () => {
    await testDb.client.exec('reset role');
    await testDb.db.insert(claim).values({
      businessId: 'biz-a',
      salesOrderId: orderIds['FAKE-CLM-C'],
      claimedAt: new Date('2026-12-19T10:00:00+07:00'),
      claimedBy: 'user-a',
    });
    await testDb.actAsApp();

    const claimed = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'claimed' }),
      NOW,
    );
    const open = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'needs_action' }),
      NOW,
    );

    expect(idsOf(claimed.rows)).toEqual(['FAKE-CLM-C']);
    expect(claimed.rows[0].claimedAt).toBe('2026-12-19T03:00:00.000Z');
    expect(idsOf(open.rows)).toEqual(['FAKE-CLM-A']);
  });

  it('should filter by kind and by the order ID search', async () => {
    const failed = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ kind: 'failed_delivery' }),
      NOW,
    );
    const search = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ q: 'CLM-A' }),
      NOW,
    );

    expect(idsOf(failed.rows)).toEqual(['FAKE-CLM-B']);
    expect(idsOf(search.rows)).toEqual(['FAKE-CLM-A']);
  });

  it('should slice the rows on the server with the page and page size', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'claimable', page: 2, pageSize: 2 }),
      NOW,
    );

    expect(page.total).toBe(3);
    expect(idsOf(page.rows)).toEqual(['FAKE-CLM-A']);
  });

  it('should leave the net shipping loss empty until the settlement import', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ kind: 'failed_delivery' }),
      NOW,
    );

    expect(page.rows[0].netShippingLoss).toBeNull();
  });

  it('should refuse a User without the Sales grant with ClaimListForbiddenError', async () => {
    await expect(
      loadClaimListPage(testDb.db, noneA, query(), NOW),
    ).rejects.toBeInstanceOf(ClaimListForbiddenError);
  });

  it('should use the Response window of the platform', async () => {
    await testDb.client.exec('reset role');
    await testDb.db
      .update(claimWindow)
      .set({ hours: 96 })
      .where(eq(claimWindow.platformCode, 'tiktok_shop'));
    await testDb.actAsApp();

    // With 96 hours, the nearest deadline is 2 days and 6 hours away: none is under 48 hours.
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ tab: 'needs_action' }),
      NOW,
    );

    expect(page.total).toBe(0);
  });

  it('should report the SKU and whether the start is the order time', async () => {
    const page = await loadClaimListPage(
      testDb.db,
      salesA,
      query({ kind: 'failed_delivery' }),
      NOW,
    );

    expect(page.rows[0]).toMatchObject({
      sku: 'FAKE-SKU-1',
      startFromOrderTime: false,
    });
  });
});
