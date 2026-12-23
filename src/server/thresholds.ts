import 'server-only';

import { eq } from 'drizzle-orm';
import {
  SLOW_COVER_DAYS_DEFAULT,
  SLOW_DROP_RATE_DEFAULT,
  SLOW_MIN_ORDERS_DEFAULT,
} from '@/constants';
import type { BusinessScope, SlowThresholds } from '@/types';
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
