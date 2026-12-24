import 'server-only';

import { z } from 'zod';
import {
  claimListSearchSchema,
  claimMarkInputSchema,
  claimWindowInputSchema,
} from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ClaimListForbiddenError, loadClaimListPage } from './claim-list-api';
import { ClaimMarkError, markClaimed, unmarkClaimed } from './claim-mark';
import { loadClaimWindows, saveClaimWindow } from './claim-window';
import { ModuleAccessError } from './module-access';

// The claim API (T-143). Each function runs for an account that has passed its route's
// permission check; it resolves the caller's Business, runs the service and turns its errors
// into HTTP answers.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ClaimMarkError || error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    if (error instanceof ClaimListForbiddenError)
      return json({ error: error.message }, 403);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

const readJson = async (request: Request): Promise<unknown> =>
  request.json().catch(() => null);

// The claim list for the URL's search (Sales grant; refused otherwise).
export const getClaimListRoute = (userId: string, url: URL) =>
  answer(async () => {
    const query = claimListSearchSchema.parse(
      Object.fromEntries(url.searchParams),
    );
    const page = await withDb(async db =>
      loadClaimListPage(db, await invitationScopeFor(db, userId), query),
    );
    return json(page);
  });

// Marks or unmarks one order as claimed (Admin only). A body that is not valid answers 400.
export const markClaimRoute = (
  userId: string,
  orderId: string,
  request: Request,
) =>
  answer(async () => {
    const parsed = claimMarkInputSchema.safeParse(await readJson(request));
    if (!parsed.success)
      return json(
        {
          error:
            'Check the claim: claimed (true or false) and a note up to 500 characters',
        },
        400,
      );
    if (!z.uuid().safeParse(orderId).success)
      return json({ error: 'Order not found' }, 404);

    const scopeOf = (db: TenantDatabase) => invitationScopeFor(db, userId);
    const claimed = await withDb(async db => {
      const scope = await scopeOf(db);
      return parsed.data.claimed
        ? markClaimed(db, scope, orderId, parsed.data.note ?? null)
        : unmarkClaimed(db, scope, orderId);
    });
    return json({ claimed: parsed.data.claimed, changed: claimed });
  });

// The Response window of each platform (Sales grant to read).
export const getClaimWindowsRoute = (userId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        loadClaimWindows(db, await invitationScopeFor(db, userId)),
      ),
    ),
  );

// Saves the Response window of one platform (Admin only). Hours outside 1 to 720 answer 400.
export const saveClaimWindowRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = claimWindowInputSchema.safeParse(await readJson(request));
    if (!parsed.success)
      return json(
        { error: 'Check the window: a platform and whole hours from 1 to 720' },
        400,
      );
    const windows = await withDb(async db =>
      saveClaimWindow(
        db,
        await invitationScopeFor(db, userId),
        parsed.data.platform,
        parsed.data.hours,
      ),
    );
    return json(windows);
  });

/** The Response window of each platform for the signed-in person's Business. */
export const loadClaimWindowsForUser = (userId: string) =>
  withDb(async db =>
    loadClaimWindows(db, await invitationScopeFor(db, userId)),
  );
