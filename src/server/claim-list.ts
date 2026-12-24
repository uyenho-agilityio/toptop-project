import 'server-only';

import {
  and,
  asc,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  type SQL,
  sql,
} from 'drizzle-orm';
import {
  APP_UTC_OFFSET,
  CLAIM_WINDOW_HOURS_DEFAULT,
  type ClaimTab,
  type ShopPlatformCode,
} from '@/constants';
import type { ClaimListSearch } from '@/schemas';
import type { BusinessScope, ClaimListPage, ClaimRow } from '@/types';
import {
  addDays,
  claimStartOf,
  deadlineOf,
  hoursLeft,
  isDueSoon,
} from '@/utils';
import { withBusiness, type TenantDatabase } from './database';
import {
  claim,
  claimWindow,
  orderLine,
  salesOrder,
  shop,
} from './database/tables';

// The claim list read (T-143, spec Q-CLM-1, Q-CLM-8). The candidates are the return/refund and
// failed-delivery orders of the Business, filtered in SQL; the deadline and the tab are worked
// out here from the file's Cancelled Time and the Response window, then sorted by the nearest
// deadline and sliced on the server. The read runs inside `withBusiness`.

const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

type Candidate = {
  orderId: string;
  platformOrderId: string;
  platform: ShopPlatformCode;
  shopName: string;
  kind: ClaimRow['kind'];
  paymentMethod: string | null;
  reason: string | null;
  orderTime: Date;
  claimedAt: Date | null;
};

const candidateConditions = (
  businessId: string,
  query: ClaimListSearch,
): (SQL | undefined)[] => [
  eq(salesOrder.businessId, businessId),
  query.kind === 'all'
    ? sql`${salesOrder.outcome} in ('return_refund', 'failed_delivery')`
    : eq(salesOrder.outcome, query.kind),
  query.platform ? eq(shop.platformCode, query.platform) : undefined,
  query.payment === 'all'
    ? undefined
    : query.payment === 'cod'
      ? eq(salesOrder.paymentMethod, 'cod')
      : sql`${salesOrder.paymentMethod} is distinct from 'cod'`,
  query.q
    ? ilike(salesOrder.platformOrderId, `%${escapeLike(query.q)}%`)
    : undefined,
  query.from ? gte(salesOrder.orderTime, dayStart(query.from)) : undefined,
  query.to
    ? lt(salesOrder.orderTime, dayStart(addDays(query.to, 1)))
    : undefined,
];

const loadCandidates = async (
  tx: Parameters<Parameters<typeof withBusiness>[2]>[0]['tx'],
  businessId: string,
  query: ClaimListSearch,
): Promise<Candidate[]> =>
  tx
    .select({
      orderId: salesOrder.id,
      platformOrderId: salesOrder.platformOrderId,
      platform: shop.platformCode,
      shopName: shop.name,
      outcome: salesOrder.outcome,
      paymentMethod: salesOrder.paymentMethod,
      reason: salesOrder.cancelReason,
      orderTime: salesOrder.orderTime,
      claimedAt: claim.claimedAt,
    })
    .from(salesOrder)
    .innerJoin(
      shop,
      and(
        eq(shop.businessId, salesOrder.businessId),
        eq(shop.id, salesOrder.shopId),
      ),
    )
    .leftJoin(
      claim,
      and(
        eq(claim.businessId, salesOrder.businessId),
        eq(claim.salesOrderId, salesOrder.id),
      ),
    )
    .where(and(...candidateConditions(businessId, query)))
    .then(rows =>
      rows.map(row => ({
        orderId: row.orderId,
        platformOrderId: row.platformOrderId,
        platform: row.platform as ShopPlatformCode,
        shopName: row.shopName,
        kind: row.outcome as ClaimRow['kind'],
        paymentMethod: row.paymentMethod,
        reason: row.reason,
        orderTime: row.orderTime,
        claimedAt: row.claimedAt,
      })),
    );

/** One page of claim rows for the Business, with the search, filters and tab of the URL. */
export const loadClaimListRows = (
  db: TenantDatabase,
  scope: BusinessScope,
  query: ClaimListSearch,
  now: Date,
): Promise<ClaimListPage> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const candidates = await loadCandidates(tx, businessId, query);
    const orderIds = candidates.map(order => order.orderId);

    const lines =
      orderIds.length === 0
        ? []
        : await tx
            .select()
            .from(orderLine)
            .where(
              and(
                eq(orderLine.businessId, businessId),
                inArray(orderLine.salesOrderId, orderIds),
              ),
            )
            .orderBy(asc(orderLine.lineNo));
    const windows = await tx
      .select()
      .from(claimWindow)
      .where(eq(claimWindow.businessId, businessId));
    const windowOf = (platform: ShopPlatformCode) =>
      windows.find(row => row.platformCode === platform)?.hours ??
      CLAIM_WINDOW_HOURS_DEFAULT;

    const rows: ClaimRow[] = candidates.map(order => {
      const own = lines.filter(line => line.salesOrderId === order.orderId);
      const start = claimStartOf(
        (own[0]?.raw as Record<string, unknown> | null) ?? null,
        order.orderTime,
      );
      const deadline = deadlineOf(start.start, windowOf(order.platform));
      const left = hoursLeft(deadline, now);
      return {
        orderId: order.orderId,
        platformOrderId: order.platformOrderId,
        platform: order.platform,
        shopName: order.shopName,
        kind: order.kind,
        paymentMethod: order.paymentMethod,
        value: own.reduce(
          (sum, line) => sum + line.quantity * line.unitPrice - line.discount,
          0,
        ),
        reason: order.reason,
        startAt: start.start.toISOString(),
        deadline: deadline.toISOString(),
        hoursLeft: left,
        overdue: left <= 0,
        estimate: true,
        claimed: order.claimedAt !== null,
        claimedAt: order.claimedAt?.toISOString() ?? null,
        netShippingLoss: null,
        sku: own[0]?.sku ?? null,
        startFromOrderTime: start.fromOrderTime,
      };
    });

    const inTab = (tab: ClaimTab) => (row: ClaimRow) =>
      tab === 'claimed'
        ? row.claimed
        : tab === 'claimable'
          ? !row.claimed
          : !row.claimed && isDueSoon(row.hoursLeft);
    const counts = Object.fromEntries(
      (['needs_action', 'claimable', 'claimed'] as const).map(tab => [
        tab,
        rows.filter(inTab(tab)).length,
      ]),
    ) as Record<ClaimTab, number>;

    const sorted = rows
      .filter(inTab(query.tab))
      .sort(
        (a, b) =>
          a.deadline.localeCompare(b.deadline) ||
          a.platformOrderId.localeCompare(b.platformOrderId),
      );
    const start = (query.page - 1) * query.pageSize;

    return {
      rows: sorted.slice(start, start + query.pageSize),
      total: sorted.length,
      page: query.page,
      pageSize: query.pageSize,
      counts,
    };
  });
