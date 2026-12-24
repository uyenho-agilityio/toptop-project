import 'server-only';

import type { ClaimListSearch } from '@/schemas';
import type { BusinessScope, ClaimListPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { loadClaimListRows } from './claim-list';
import { isBusinessPermitted } from './permissions';

// The claim list read (T-143). The Sales module check runs here: a person without the Sales
// grant is refused (403), as for the order list.

export class ClaimListForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'ClaimListForbiddenError';
  }
}

/** One page of the claim list for a scope; refuses a scope without the Sales grant. */
export const loadClaimListPage = async (
  db: TenantDatabase,
  scope: BusinessScope,
  query: ClaimListSearch,
  now: Date = new Date(),
): Promise<ClaimListPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new ClaimListForbiddenError();
  return loadClaimListRows(db, scope, query, now);
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The claim list of the signed-in person's Business. */
export const loadClaimListForUser = (
  userId: string,
  query: ClaimListSearch,
): Promise<ClaimListPage> =>
  withDb(async db =>
    loadClaimListPage(db, await invitationScopeFor(db, userId), query),
  );
