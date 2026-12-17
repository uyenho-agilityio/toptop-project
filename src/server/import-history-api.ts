import 'server-only';

import { createDb, type TenantDatabase } from './database';
import { listImportHistory } from './import-history';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';

// The import history for the caller's Business (T-38, Admin only). The import page
// calls this loader; the history has no API route of its own.

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const loadImportHistory = (
  userId: string,
  filter: { page?: number; pageSize?: number },
) =>
  withDb(async db =>
    listImportHistory(db, await invitationScopeFor(db, userId), filter),
  );
