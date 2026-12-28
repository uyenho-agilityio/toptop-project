import 'server-only';

import type { FilterParams } from '@/schemas';
import type { BusinessScope } from '@/types';
import {
  estimateClv,
  summarizeRfm,
  type ClvEstimate,
  type ClvOrder,
  type RfmBuyer,
  type RfmPlatformSummary,
} from '@/utils';
import { createDb, type TenantDatabase } from './database';
import { loadKeyedOrderRows } from './customer-orders';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted } from './permissions';
import { loadRfmThresholds } from './thresholds';

// The RFM segments and CLV read (T-151, spec m4-customers Q-CUS-5 to Q-CUS-7). Only valid keyed
// orders up to the end of the period count (design round 2, R3-Q3). Segments and CLV are computed
// per platform. The buyer key is used only to group orders here and never leaves this file.

const DAY_MS = 24 * 60 * 60 * 1000;

export type CustomerRfmPeriod = { to: string };

export type CustomerRfmPage = {
  rfm: RfmPlatformSummary[];
  clv: { platform: string; estimate: ClvEstimate }[];
};

export class CustomerRfmForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'CustomerRfmForbiddenError';
  }
}

// The period ends at the last instant of its last day, in Vietnam time.
const periodEndOf = (period: CustomerRfmPeriod) =>
  new Date(`${period.to}T23:59:59.999+07:00`);

export const loadCustomerRfm = async (
  db: TenantDatabase,
  scope: BusinessScope,
  period: CustomerRfmPeriod,
  filters: FilterParams = {},
): Promise<CustomerRfmPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new CustomerRfmForbiddenError();

  const thresholds = await loadRfmThresholds(db, scope);
  const end = periodEndOf(period);
  const keyed = await loadKeyedOrderRows(db, scope);
  const valid = keyed
    .filter(
      row =>
        row.outcome === 'valid' &&
        row.buyerKey !== null &&
        row.orderTime.getTime() <= end.getTime() &&
        (!filters.platform || row.platformCode === filters.platform) &&
        (!filters.shop || row.shopId === filters.shop),
    )
    .map(row => ({
      buyerKey: row.buyerKey as string,
      platform: row.platformCode,
      orderTime: row.orderTime,
      value: row.value,
    }));

  const byBuyer = new Map<
    string,
    { platform: string; last: number; count: number; monetary: number }
  >();
  valid.forEach(row => {
    const time = row.orderTime.getTime();
    const current = byBuyer.get(row.buyerKey);
    byBuyer.set(row.buyerKey, {
      platform: row.platform,
      last: Math.max(current?.last ?? time, time),
      count: (current?.count ?? 0) + 1,
      monetary: (current?.monetary ?? 0) + row.value,
    });
  });
  const buyers: RfmBuyer[] = [...byBuyer].map(([buyerKey, buyer]) => ({
    buyerKey,
    platform: buyer.platform,
    recencyDays: Math.floor((end.getTime() - buyer.last) / DAY_MS),
    frequency: buyer.count,
    monetary: buyer.monetary,
  }));

  const ordersByPlatform = new Map<string, ClvOrder[]>();
  valid.forEach(row => {
    ordersByPlatform.set(row.platform, [
      ...(ordersByPlatform.get(row.platform) ?? []),
      row,
    ]);
  });
  return {
    rfm: summarizeRfm(buyers, thresholds),
    clv: [...ordersByPlatform].map(([platform, orders]) => ({
      platform,
      estimate: estimateClv(orders, end),
    })),
  };
};

// The page read: the Business comes from the user's invitation scope, as the cohort read does.
export const loadCustomerRfmForUser = (
  userId: string,
  period: CustomerRfmPeriod,
  filters: FilterParams = {},
): Promise<CustomerRfmPage> => {
  const env = getServerEnv();
  return (async () => {
    const db = createDb(env.DATABASE_URL);
    return loadCustomerRfm(
      db,
      await invitationScopeFor(db, userId),
      period,
      filters,
    );
  })();
};
