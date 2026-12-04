import 'server-only';

import type { DateRange, FilterShop, MetricsComparison } from '@/types';
import { createDb } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { loadFilterShops, loadOverviewComparison } from './orders';

// The reads of the platform and shop filter and the Overview's numbers (T-23).
// Each function runs for an account that has already passed the access check
// (`requireAccess`), and resolves that person's Business before it reads.

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The active shops for the filter, of the signed-in person's Business. */
export const loadFilterShopsForUser = (userId: string): Promise<FilterShop[]> =>
  withDb(async db => loadFilterShops(db, await invitationScopeFor(db, userId)));

/** The Overview's Orders and Revenue for the period and the chosen shops. */
export const loadOverviewForUser = (
  userId: string,
  input: { current: DateRange; previous: DateRange; shopIds: string[] },
): Promise<MetricsComparison> =>
  withDb(async db =>
    loadOverviewComparison(db, await invitationScopeFor(db, userId), input),
  );
