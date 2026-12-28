import 'server-only';

import { and, eq, isNotNull } from 'drizzle-orm';
import type { FilterParams } from '@/schemas';
import type { BusinessScope } from '@/types';
import {
  summarizeCohorts,
  type CohortOrder,
  type CohortRow,
  type CohortSummary,
} from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { orderLine, salesOrder, shop } from './database/tables';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted } from './permissions';

// The customer cohort read (T-150, spec m4-customers Q-CUS-3, Q-CUS-4). Every keyed order of
// the Business is read, not only the selected months, so a returning buyer keeps the month of
// their true first valid order. Only valid orders count (outcome 'valid'). When a shop is chosen,
// only that shop's orders count, so its buyers' first order and first product are taken from that
// shop. The months select which cohort rows are returned. Rows are computed in src/utils; the
// buyer key never leaves here.

export type CustomerCohortMonths = { from: string; to: string };

export type CustomerCohortPage = {
  summary: CohortSummary;
  // The first month that has keyed orders; the screen says keys exist from this month.
  keysFrom: string | null;
};

export class CustomerCohortForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'CustomerCohortForbiddenError';
  }
}

const vietnamMonth = (date: Date) =>
  new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 7);

const inMonths = (summary: CohortSummary, months: CustomerCohortMonths) => {
  const keep = (rows: CohortSummary['byPlatform'][string]) =>
    rows.filter(row => row.month >= months.from && row.month <= months.to);
  const filterGroups = (groups: Record<string, CohortRow[]>) =>
    Object.fromEntries(
      Object.entries(groups)
        .map(([key, rows]) => [key, keep(rows)] as const)
        .filter(([, rows]) => rows.length > 0),
    );
  return {
    byPlatform: filterGroups(summary.byPlatform),
    byProduct: Object.fromEntries(
      Object.entries(summary.byProduct)
        .map(([platform, groups]) => [platform, filterGroups(groups)] as const)
        .filter(([, groups]) => Object.keys(groups).length > 0),
    ),
  };
};

const loadKeyedOrders = (
  db: TenantDatabase,
  scope: BusinessScope,
  filters: FilterParams,
): Promise<{ orders: CohortOrder[]; keyedTimes: Date[] }> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const keyed = await tx
      .select({
        id: salesOrder.id,
        buyerKey: salesOrder.buyerKey,
        orderTime: salesOrder.orderTime,
        outcome: salesOrder.outcome,
        platformCode: shop.platformCode,
        shopId: salesOrder.shopId,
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
          isNotNull(salesOrder.buyerKey),
        ),
      );

    const lines = await tx
      .select({
        salesOrderId: orderLine.salesOrderId,
        lineNo: orderLine.lineNo,
        sku: orderLine.sku,
      })
      .from(orderLine)
      .innerJoin(
        salesOrder,
        and(
          eq(salesOrder.businessId, orderLine.businessId),
          eq(salesOrder.id, orderLine.salesOrderId),
        ),
      )
      .where(
        and(
          eq(orderLine.businessId, businessId),
          eq(salesOrder.outcome, 'valid'),
          isNotNull(salesOrder.buyerKey),
        ),
      );

    // The SKU of the lowest line number of each order (T-150 design, product identity).
    const firstSku = new Map<string, string>();
    [...lines]
      .sort((a, b) => a.lineNo - b.lineNo)
      .forEach(line => {
        if (!firstSku.has(line.salesOrderId))
          firstSku.set(line.salesOrderId, line.sku);
      });

    const orders = keyed
      .filter(
        row =>
          row.outcome === 'valid' &&
          row.buyerKey !== null &&
          (!filters.platform || row.platformCode === filters.platform) &&
          (!filters.shop || row.shopId === filters.shop),
      )
      .map(row => ({
        buyerKey: row.buyerKey as string,
        platform: row.platformCode,
        orderTime: row.orderTime,
        sku: firstSku.get(row.id) ?? null,
      }));
    // Only valid orders set the data end and the first key month (Q-CUS-4).
    return {
      orders,
      keyedTimes: keyed
        .filter(row => row.outcome === 'valid')
        .map(row => row.orderTime),
    };
  });

export const loadCustomerCohort = async (
  db: TenantDatabase,
  scope: BusinessScope,
  months: CustomerCohortMonths,
  filters: FilterParams = {},
): Promise<CustomerCohortPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new CustomerCohortForbiddenError();

  const { orders, keyedTimes } = await loadKeyedOrders(db, scope, filters);
  // The data end is the latest keyed order of the Business, so a past period reads the same
  // after import (T-150 round 2, R2-2). Closed windows count only up to this instant.
  const dataEnd = keyedTimes.reduce<Date | null>(
    (latest, time) => (latest === null || time > latest ? time : latest),
    null,
  );
  const earliest = keyedTimes.reduce<Date | null>(
    (first, time) => (first === null || time < first ? time : first),
    null,
  );

  const summary = dataEnd
    ? summarizeCohorts(orders, dataEnd)
    : { byPlatform: {}, byProduct: {} };
  return {
    summary: inMonths(summary, months),
    keysFrom: earliest ? vietnamMonth(earliest) : null,
  };
};

// The page read: the Business comes from the user's invitation scope, as the Sales overview does.
export const loadCustomerCohortForUser = (
  userId: string,
  months: CustomerCohortMonths,
  filters: FilterParams = {},
): Promise<CustomerCohortPage> => {
  const env = getServerEnv();
  return (async () => {
    const db = createDb(env.DATABASE_URL);
    return loadCustomerCohort(
      db,
      await invitationScopeFor(db, userId),
      months,
      filters,
    );
  })();
};
