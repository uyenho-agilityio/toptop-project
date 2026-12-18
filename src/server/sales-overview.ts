import 'server-only';

import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { APP_UTC_OFFSET, type OrderOutcome } from '@/constants';
import type { FilterParams } from '@/schemas';
import type {
  BusinessScope,
  SalesOverviewOrder,
  SalesOverviewPage,
} from '@/types';
import {
  addDays,
  compareSalesOverview,
  countSystemCancelled,
  summarizeSalesOverview,
} from '@/utils';
import { createDb, withBusiness, type TenantDatabase } from './database';
import { orderLine, salesOrder, shop } from './database/tables';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted } from './permissions';

// The Sales overview read (T-48). The orders of the period are read inside `withBusiness`,
// so the Business filter and RLS both apply; the figures come from the pure summary in
// src/utils (Q-SAL-1, Q-SAL-3). The platform and shop filters come from the URL.

export type SalesOverviewRange = { from: string; to: string };

export class SalesOverviewForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'SalesOverviewForbiddenError';
  }
}

// The start of a Vietnam day as an instant. Vietnam has no daylight saving time.
const dayStart = (day: string) => new Date(`${day}T00:00:00${APP_UTC_OFFSET}`);

const loadPlacedOrders = (
  db: TenantDatabase,
  scope: BusinessScope,
  range: SalesOverviewRange,
  filters: FilterParams,
): Promise<SalesOverviewOrder[]> =>
  withBusiness(db, scope, async ({ tx, businessId }) => {
    const rows = await tx
      .select({
        id: salesOrder.id,
        status: salesOrder.status,
        outcome: salesOrder.outcome,
        cancelledBy: salesOrder.cancelledBy,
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
          gte(salesOrder.orderTime, dayStart(range.from)),
          lt(salesOrder.orderTime, dayStart(addDays(range.to, 1))),
          filters.platform
            ? eq(shop.platformCode, filters.platform)
            : undefined,
          filters.shop ? eq(salesOrder.shopId, filters.shop) : undefined,
        ),
      );
    if (rows.length === 0) return [];

    const lines = await tx
      .select({
        salesOrderId: orderLine.salesOrderId,
        quantity: orderLine.quantity,
        unitPrice: orderLine.unitPrice,
        discount: orderLine.discount,
      })
      .from(orderLine)
      .where(
        and(
          eq(orderLine.businessId, businessId),
          inArray(
            orderLine.salesOrderId,
            rows.map(row => row.id),
          ),
        ),
      );

    const linesByOrder = new Map<string, SalesOverviewOrder['lines']>();
    for (const line of lines) {
      linesByOrder.set(line.salesOrderId, [
        ...(linesByOrder.get(line.salesOrderId) ?? []),
        {
          quantity: line.quantity,
          price: line.unitPrice,
          discount: line.discount,
        },
      ]);
    }

    return rows.map(row => ({
      status: row.status as SalesOverviewOrder['status'],
      outcome: row.outcome as OrderOutcome,
      cancelledBy: row.cancelledBy,
      lines: linesByOrder.get(row.id) ?? [],
    }));
  });

/** The Sales overview figures for a scope; refuses a scope without the Sales grant. */
export const loadSalesOverview = async (
  db: TenantDatabase,
  scope: BusinessScope,
  range: SalesOverviewRange,
  filters: FilterParams,
  previous?: SalesOverviewRange,
): Promise<SalesOverviewPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new SalesOverviewForbiddenError();
  const orders = await loadPlacedOrders(db, scope, range, filters);
  const summary = summarizeSalesOverview(orders);
  // The change line needs the previous period (same length); without it no card shows a change.
  const changes = previous
    ? compareSalesOverview(
        summary,
        summarizeSalesOverview(
          await loadPlacedOrders(db, scope, previous, filters),
        ),
      )
    : {};
  return {
    ...summary,
    changes,
    // Claim and reconciliation counts need T-143 and T-145; until then they are not available.
    attention: {
      systemCancelled: countSystemCancelled(orders),
      claimable: null,
      dueSoon: null,
      reconciliation: null,
    },
  };
};

/** The Sales overview of the signed-in person's Business. */
export const loadSalesOverviewForUser = (
  userId: string,
  range: SalesOverviewRange,
  filters: FilterParams,
  previous?: SalesOverviewRange,
): Promise<SalesOverviewPage> => {
  const env = getServerEnv();
  return (async () => {
    const db = createDb(env.DATABASE_URL);
    return loadSalesOverview(
      db,
      await invitationScopeFor(db, userId),
      range,
      filters,
      previous,
    );
  })();
};
