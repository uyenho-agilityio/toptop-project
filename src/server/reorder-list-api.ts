import 'server-only';

import type { PageRequest, ReorderListPage } from '@/types';
import { paginate } from '@/utils';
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

export const loadReorderList = (
  userId: string,
  request: PageRequest,
): Promise<ReorderListPage> =>
  withDb(async db => {
    const all = await listReorderItems(
      db,
      await invitationScopeFor(db, userId),
    );
    const listed = paginate(all.rows, request.page, request.pageSize);
    return { ...all, rows: listed.rows, paging: listed.paging };
  });
