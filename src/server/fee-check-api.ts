import 'server-only';

import { feeCheckSearchSchema } from '@/schemas';
import type { FeeCheckPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import {
  FeeCheckForbiddenError,
  loadFeeCheck,
  type FeeCheckPaging,
  type FeeCheckRange,
} from './fee-check';
import { InvitationError, invitationScopeFor } from './invitations';

// The fee check API (T-144). The route checks the finance grant; the service checks the Admin role.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** The flagged orders of the period for the caller's Business (Admin only). */
export const getFeeCheckRoute = async (
  userId: string,
  url: URL,
): Promise<Response> => {
  const parsed = feeCheckSearchSchema.safeParse(
    Object.fromEntries(url.searchParams),
  );
  if (!parsed.success)
    return json({ error: 'Check the period: from and to as YYYY-MM-DD' }, 400);
  const { from, to, page, pageSize } = parsed.data;
  try {
    const result: FeeCheckPage = await withDb(async db =>
      loadFeeCheck(
        db,
        await invitationScopeFor(db, userId),
        { from, to },
        { page, pageSize },
      ),
    );
    return json(result);
  } catch (error) {
    if (error instanceof FeeCheckForbiddenError)
      return json({ error: error.message }, 403);
    // An account with no Business is refused with the invitation status (403), not a 500.
    if (error instanceof InvitationError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

/** The fee check for the signed-in person's Business (Admin only). */
export const loadFeeCheckForUser = (
  userId: string,
  range: FeeCheckRange,
  paging: FeeCheckPaging,
) =>
  withDb(async db =>
    loadFeeCheck(db, await invitationScopeFor(db, userId), range, paging),
  );
