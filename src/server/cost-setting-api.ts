import 'server-only';

import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import {
  CostSettingError,
  getCostSettings,
  setCostSetting,
} from './cost-setting';
import { InvitationError, invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';

// The cost settings API (T-26). Reading needs the profit view; saving is Admin only, checked
// again inside the service (Q-SEC-1).

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof CostSettingError ||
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

export const getCostSettingsRoute = (userId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        getCostSettings(db, await invitationScopeFor(db, userId)),
      ),
    ),
  );

export const setCostSettingRoute = (userId: string, request: Request) =>
  answer(async () => {
    const body = await request.json().catch(() => null);
    const saved = await withDb(async db =>
      setCostSetting(db, await invitationScopeFor(db, userId), body),
    );
    return json(saved);
  });
