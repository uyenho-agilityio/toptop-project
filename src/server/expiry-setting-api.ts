import 'server-only';

import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { InvitationError, invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import { appToday, expiringItemCount } from './lot-stock';
import {
  ExpirySettingError,
  getExpirySetting,
  setExpirySetting,
} from './expiry-setting';

// The expiry warning window API (T-68). Each function runs for an account that has passed its
// route's permission check; it resolves the caller's Business, runs the service and turns its
// errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof ExpirySettingError ||
      error instanceof ModuleAccessError ||
      error instanceof InvitationError
    )
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const getExpirySettingRoute = (userId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        getExpirySetting(db, await invitationScopeFor(db, userId)),
      ),
    ),
  );

// Saves the window (Admin only). A day count outside 1 to 365 answers 400.
export const setExpirySettingRoute = (userId: string, request: Request) =>
  answer(async () => {
    const body = await request.json().catch(() => null);
    const saved = await withDb(async db =>
      setExpirySetting(db, await invitationScopeFor(db, userId), body),
    );
    return json(saved);
  });

// How many items have a lot expiring within the warning window, and the window (T-68).
export const getExpirySummaryRoute = (userId: string) =>
  answer(async () =>
    withDb(async db => {
      const scope = await invitationScopeFor(db, userId);
      const { warnDays } = await getExpirySetting(db, scope);
      const expiringItems = await expiringItemCount(
        db,
        scope,
        appToday(),
        warnDays,
      );
      return json({ expiringItems, warnDays });
    }),
  );
