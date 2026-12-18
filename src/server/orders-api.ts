import 'server-only';

import { overviewInputSchema } from '@/schemas';
import type { CostTotal, VariableCostName } from '@/utils';
import type { FilterShop, MetricsComparison } from '@/types';
import { createDb } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { loadFilterShops, loadOverviewComparison } from './orders';
import { isBusinessPermitted } from './permissions';
import { loadVariableCosts } from './variable-costs';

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
  input: unknown,
): Promise<MetricsComparison> => {
  // Every value is checked before it reaches a query (ranges and shop ids).
  const checked = overviewInputSchema.parse(input);
  return withDb(async db => {
    const scope = await invitationScopeFor(db, userId);
    // Orders are read only for a person who may open Sales (spec Q-AUTH-9).
    const canReadSales = await isBusinessPermitted(db, scope, {
      module: 'sales',
    });
    return loadOverviewComparison(db, scope, {
      ...checked,
      shopIds: canReadSales ? checked.shopIds : [],
    });
  });
};

/**
 * The variable costs of the Overview (T-26): platform fees, transaction fees, shipping,
 * packaging, affiliate commission and withheld tax. Money, so Finance only; a person without it
 * gets nothing (spec Q-AUTH-9).
 */
export const loadVariableCostsForUser = (
  userId: string,
  input: unknown,
): Promise<Record<VariableCostName, CostTotal> | null> => {
  const checked = overviewInputSchema.parse(input);
  return withDb(async db => {
    const scope = await invitationScopeFor(db, userId);
    const canReadFinance = await isBusinessPermitted(db, scope, {
      module: 'finance',
    });
    if (!canReadFinance) return null;
    return loadVariableCosts(db, scope, {
      from: checked.current.from,
      to: checked.current.to,
      shopIds: checked.shopIds,
    });
  });
};
