import 'server-only';

import { sql } from 'drizzle-orm';
import { pgPolicy } from 'drizzle-orm/pg-core';

// The one RLS policy of every tenant table (Q-FND-2): a row is visible and
// writable only when its business_id equals the transaction's Business, set by
// `withBusiness`. With no Business set, current_setting returns null and no
// row matches. FORCE ROW LEVEL SECURITY is set in the migration.
export const businessIsolation = (name: string) =>
  pgPolicy(name, {
    for: 'all',
    using: sql`business_id = current_setting('app.business_id', true)`,
    withCheck: sql`business_id = current_setting('app.business_id', true)`,
  });

// Split policies for the append-only change log (T-08, Q-LOG-2): a Business reads
// and inserts its own rows, and no policy lets it update or delete one, even if a
// grant were added later.
export const businessRead = (name: string) =>
  pgPolicy(name, {
    for: 'select',
    using: sql`business_id = current_setting('app.business_id', true)`,
  });

export const businessInsert = (name: string) =>
  pgPolicy(name, {
    for: 'insert',
    withCheck: sql`business_id = current_setting('app.business_id', true)`,
  });
