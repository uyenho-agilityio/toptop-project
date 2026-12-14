import 'server-only';

import type { ReorderListPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { listReorderItems } from './reorder-list';

// The Products-to-reorder list for the page and the Overview card (T-71). The caller has
// passed the module check; the list service checks the `inventory` permission itself.

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const loadReorderList = (userId: string): Promise<ReorderListPage> =>
  withDb(async db =>
    listReorderItems(db, await invitationScopeFor(db, userId)),
  );
