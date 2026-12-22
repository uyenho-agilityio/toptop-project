import 'server-only';

import { z } from 'zod';
import type { PageRequest, PlatformListingPage } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import {
  EXPORT_KINDS,
  exportRowsFor,
  type ExportKind,
} from './listings-export';
import {
  changeListingLink,
  confirmListings,
  createItemsFor,
  previewCreateItemsFor,
  listActiveItemOptions,
  listPlatformListings,
  ListingError,
} from './listings';
import { ModuleAccessError } from './module-access';

// The platform link API (T-65). Each function runs for an account that has passed its
// route's permission check; it resolves the caller's Business, runs the service and turns
// its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ListingError)
      return json({ error: error.message }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return json({ error: 'Check the link: a value is not valid' }, 400);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The Platform products of one status, for the Inventory tab (Q7).
export const loadPlatformListings = (
  userId: string,
  status: 'pending' | 'linked',
  request: PageRequest,
): Promise<PlatformListingPage> =>
  withDb(async db =>
    listPlatformListings(
      db,
      await invitationScopeFor(db, userId),
      status,
      request,
    ),
  );

// The active items offered in the confirm dialog (T-156): all of them, not one page.
export const loadActiveItemOptions = (userId: string) =>
  withDb(async db =>
    listActiveItemOptions(db, await invitationScopeFor(db, userId)),
  );

// Confirms pending products (Admin only). The body is the confirm input (Q-MAP-4, Q6).
export const confirmListingsRoute = (userId: string, request: Request) =>
  answer(async () => {
    const body = await request.json().catch(() => null);
    await withDb(async db =>
      confirmListings(db, await invitationScopeFor(db, userId), body),
    );
    return json({ ok: true });
  });

// Changes the items of a linked product (Admin only, P-CAT-2). The body names the lines.
export const changeListingLinkRoute = (
  userId: string,
  listingId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(listingId).success)
      return json({ error: 'Platform product not found' }, 404);
    const body = await request.json().catch(() => null);
    const components = (body as { components?: unknown } | null)?.components;
    await withDb(async db =>
      changeListingLink(
        db,
        await invitationScopeFor(db, userId),
        listingId,
        components,
      ),
    );
    return json({ ok: true });
  });

// The create action (Q-MAP-4, Admin only): the preview before the run, then the run.
export const previewCreateItemsRoute = (userId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        previewCreateItemsFor(db, await invitationScopeFor(db, userId)),
      ),
    ),
  );

export const createItemsRoute = (userId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        createItemsFor(db, await invitationScopeFor(db, userId)),
      ),
    ),
  );

// The export of the items or the platform products (Q-TPL-3, Admin only): the rows of the
// layout, which the screen writes as a file.
export const exportListingsRoute = (userId: string, request: Request) =>
  answer(async () => {
    const kind = new URL(request.url).searchParams.get('kind');
    if (!EXPORT_KINDS.some(value => value === kind))
      return json({ error: 'Choose items or platform' }, 400);
    const rows = await withDb(async db =>
      exportRowsFor(
        db,
        await invitationScopeFor(db, userId),
        kind as ExportKind,
      ),
    );
    return json({ rows });
  });
