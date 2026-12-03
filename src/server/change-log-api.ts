import 'server-only';

import { createDb, type TenantDatabase } from './database';
import type { ChangeLogFilter } from '@/types';
import { listChangeLog } from './change-log-query';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';

// The change log for the caller's Business (T-08, Admin only). The page calls
// this loader; it has no API route, since the log is read-only and not edited.

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const loadChangeLog = (userId: string, filter: ChangeLogFilter) =>
  withDb(async db =>
    listChangeLog(db, await invitationScopeFor(db, userId), filter),
  );
