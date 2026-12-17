import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import {
  APP_UTC_OFFSET,
  type OrderOutcome,
  type PaymentMethod,
  type ProvincePaymentFilter,
} from '@/constants';
import type { BusinessScope } from '@/types';
import {
  addDays,
  returnCostOf,
  summarizeProvinces,
  type ProvinceOrderRow,
  type ProvinceSummaryRow,
} from '@/utils';
import {
  createDb,
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { salesOrder, settlementLine, shop } from './database/tables';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted } from './permissions';

// The province page read (T-140). Only TikTok Shop orders are read (Q-OUT-5). The read runs
// inside `withBusiness`, so the Business filter and RLS both apply. The return cost comes from
// the settled rows of the income file (Q-PRF-5); an order not settled yet has no cost.

export type ProvinceRange = { from: string; to: string };

export class ProvinceSummaryForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'ProvinceSummaryForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const toPaymentMethod = (value: string | null): PaymentMethod =>
  value === 'cod' || value === 'prepaid' ? value : 'unknown';

const orderKey = (shopId: string, platformOrderId: string) =>
  `${shopId}|${platformOrderId}`;

// The return cost of each order that has settled rows in the income file. An order with no
// settled row is left out, so its cost is unknown (not settled yet).
const returnCostsByOrder = async (
  tx: BusinessContext['tx'],
  businessId: string,
  platformOrderIds: string[],
): Promise<Map<string, number>> => {
  const ids = [...new Set(platformOrderIds)];
  if (ids.length === 0) return new Map();
  const lines = await tx
    .select({
      shopId: settlementLine.shopId,
      platformOrderId: settlementLine.platformOrderId,
      raw: settlementLine.raw,
    })
    .from(settlementLine)
    .where(
      and(
        eq(settlementLine.businessId, businessId),
        eq(settlementLine.settlementStatus, 'settled'),
        inArray(settlementLine.platformOrderId, ids),
      ),
    );
  const grouped = new Map<string, Record<string, string>[]>();
  for (const line of lines) {
    if (line.platformOrderId === null) continue;
    const key = orderKey(line.shopId, line.platformOrderId);
    grouped.set(key, [
      ...(grouped.get(key) ?? []),
      (line.raw ?? {}) as Record<string, string>,
    ]);
  }
  const costs = new Map<string, number>();
  for (const [key, rows] of grouped) {
    const cost = returnCostOf(rows);
    if (cost !== null) costs.set(key, cost);
  }
  return costs;
};

/** The TikTok Shop orders of the period for one Business, one row per order. */
export const loadProvinceOrderRows = (
  db: TenantDatabase,
  scope: BusinessScope,
  range: ProvinceRange,
): Promise<ProvinceOrderRow[]> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const rows = await tx
      .select({
        province: salesOrder.recipientProvince,
        outcome: salesOrder.outcome,
        paymentMethod: salesOrder.paymentMethod,
        shopId: salesOrder.shopId,
        platformOrderId: salesOrder.platformOrderId,
      })
      .from(salesOrder)
      .innerJoin(
        shop,
        and(
          eq(shop.businessId, salesOrder.businessId),
          eq(shop.id, salesOrder.shopId),
        ),
      )
      .where(
        and(
          eq(salesOrder.businessId, businessId),
          eq(shop.platformCode, 'tiktok_shop'),
          gte(salesOrder.orderTime, dayStart(range.from)),
          lt(salesOrder.orderTime, dayStart(addDays(range.to, 1))),
        ),
      );

    const costs = await returnCostsByOrder(
      tx,
      businessId,
      rows.map(row => row.platformOrderId),
    );
    return rows.map(row => ({
      province: row.province,
      outcome: row.outcome as OrderOutcome,
      paymentMethod: toPaymentMethod(row.paymentMethod),
      returnCost: costs.get(orderKey(row.shopId, row.platformOrderId)) ?? null,
    }));
  });

/** The province summary for a scope; refuses a scope without the Sales grant. */
export const loadProvinceSummary = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: ProvinceRange,
  payment: ProvincePaymentFilter,
): Promise<ProvinceSummaryRow[]> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new ProvinceSummaryForbiddenError();
  return summarizeProvinces(
    await loadProvinceOrderRows(db, scope, range),
    payment,
  );
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The province summary of the signed-in person's Business. */
export const loadProvinceSummaryForUser = (
  userId: string,
  range: ProvinceRange,
  payment: ProvincePaymentFilter,
): Promise<ProvinceSummaryRow[]> =>
  withDb(async db =>
    loadProvinceSummary(
      db,
      await invitationScopeFor(db, userId),
      range,
      payment,
    ),
  );
