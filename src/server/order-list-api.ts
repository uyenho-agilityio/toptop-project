import 'server-only';

import type { OrderListSearch } from '@/schemas';
import type { BusinessScope, OrderListPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { loadOrderListRows } from './order-list';
import { isBusinessPermitted } from './permissions';

// The order list read (T-54). The Sales module check runs here: a person without the
// Sales grant is refused (403), whatever the page shows.

export class OrderListForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'OrderListForbiddenError';
  }
}

/** One page of the order list for a scope; refuses a scope without the Sales grant. */
export const loadOrderListPage = async (
  db: TenantDatabase,
  scope: BusinessScope,
  query: OrderListSearch,
): Promise<OrderListPage> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new OrderListForbiddenError();
  return loadOrderListRows(db, scope, query);
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The order list page of the signed-in person's Business. */
export const loadOrderListPageForUser = (
  userId: string,
  query: OrderListSearch,
): Promise<OrderListPage> =>
  withDb(async db =>
    loadOrderListPage(db, await invitationScopeFor(db, userId), query),
  );
