import 'server-only';

import { eq } from 'drizzle-orm';
import {
  PROBLEM_COVER_DAYS_DEFAULT,
  PROBLEM_DROP_RATE_DEFAULT,
  PROBLEM_MIN_ORDERS_DEFAULT,
  PROBLEM_RETURN_RATE_DEFAULT,
  SLOW_COVER_DAYS_DEFAULT,
  SLOW_DROP_RATE_DEFAULT,
  SLOW_MIN_ORDERS_DEFAULT,
} from '@/constants';
import type { BusinessScope, ProblemThresholds, SlowThresholds } from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { threshold } from './database/tables';

// The Business thresholds (T-52, Q-THR-1). The row is read through the Business-scoped helper;
// a Business with no row gets the defaults.
export const loadSlowThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<SlowThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      minOrders: row?.slowMinOrders ?? SLOW_MIN_ORDERS_DEFAULT,
      dropRate: row?.slowDropRate ?? SLOW_DROP_RATE_DEFAULT,
      coverDays: row?.slowCoverDays ?? SLOW_COVER_DAYS_DEFAULT,
    };
  });

// The products-with-problems thresholds (T-53, design-t53.md choice 6). Same rule as above: a
// Business with no row gets the defaults.
export const loadProblemThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ProblemThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      minOrders: row?.problemMinOrders ?? PROBLEM_MIN_ORDERS_DEFAULT,
      dropRate: row?.problemDropRate ?? PROBLEM_DROP_RATE_DEFAULT,
      returnRate: row?.problemReturnRate ?? PROBLEM_RETURN_RATE_DEFAULT,
      coverDays: row?.problemCoverDays ?? PROBLEM_COVER_DAYS_DEFAULT,
    };
  });
