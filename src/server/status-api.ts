import 'server-only';

import { statusChangeInputSchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import {
  changeAccountStatus,
  changeBusinessStatus,
  StatusError,
} from './status';

// The account and Business status API (T-125). Runs for an account that has
// passed `withAccess`; only the System Admin may change a status.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StatusError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// Reads the body first only for the System Admin, so a refused caller's body is
// never parsed. Lock and deactivate send `suspended`; unlock sends `active`.
const parseStatus = async (request: Request) => {
  const parsed = statusChangeInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  return parsed.success ? parsed.data.status : null;
};

const invalidStatus = () =>
  json({ error: 'Status must be active or suspended' }, 400);

// Locks, unlocks or deactivates a User account (T-125).
export const accountStatusRoute = (
  actorUserId: string,
  isSystemAdmin: boolean,
  targetUserId: string,
  request: Request,
) =>
  answer(async () => {
    if (!isSystemAdmin)
      throw new StatusError(403, 'Only the System Admin can change a status');
    const status = await parseStatus(request);
    if (status === null) return invalidStatus();

    await withDb(db =>
      changeAccountStatus(db, {
        actorUserId,
        isSystemAdmin,
        userId: targetUserId,
        status,
      }),
    );
    return json({ id: targetUserId, status });
  });

// Locks, unlocks or deactivates a Business (T-125).
export const businessStatusRoute = (
  actorUserId: string,
  isSystemAdmin: boolean,
  businessId: string,
  request: Request,
) =>
  answer(async () => {
    if (!isSystemAdmin)
      throw new StatusError(403, 'Only the System Admin can change a status');
    const status = await parseStatus(request);
    if (status === null) return invalidStatus();

    await withDb(db =>
      changeBusinessStatus(db, {
        actorUserId,
        isSystemAdmin,
        businessId,
        status,
      }),
    );
    return json({ id: businessId, status });
  });
