import 'server-only';

import type { SlowMovingWindowDays } from '@/constants';
import { bulkOpeningCountInputSchema } from '@/schemas';
import type {
  InventoryOverview,
  InventoryStockAge,
  MovementFilter,
  MovementPage,
  StockListPage,
  StockListSection,
} from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { InvitationError, invitationScopeFor } from './invitations';
import { InventoryItemError } from './inventory-items';
import { postBulkOpeningCount } from './inventory-bulk-count';
import { listInventoryOverview } from './inventory-overview';
import { listStockAge } from './inventory-age';
import { listMovementHistory, listStockReport } from './inventory-reports';
import { ModuleAccessError } from './module-access';
import { StockMovementError } from './stock-movements';

// The Inventory overview for the page and the bulk entry route (T-74). Each function runs
// for an account that has passed its route's permission check; the services check the rest.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InventoryItemError)
      return json({ error: error.message, reason: error.reason }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    if (error instanceof StockMovementError)
      return json({ error: error.message }, error.status);
    if (error instanceof InvitationError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The overview figures for the page (T-74). The caller passed the module check.
export const loadInventoryOverview = (
  userId: string,
  windowDays: SlowMovingWindowDays,
): Promise<InventoryOverview> =>
  withDb(async db =>
    listInventoryOverview(db, await invitationScopeFor(db, userId), {
      windowDays,
    }),
  );

// The Reports tab (T-75): one stock list, the stock age, or the movement history, read for the
// section the page shows. The caller passed the module check.
export const loadStockReport = (
  userId: string,
  section: StockListSection,
  windowDays: SlowMovingWindowDays,
  paging: { page: number; pageSize: number },
): Promise<StockListPage> =>
  withDb(async db =>
    listStockReport(db, await invitationScopeFor(db, userId), {
      section,
      windowDays,
      ...paging,
    }),
  );

export const loadStockAgeReport = (
  userId: string,
  paging: { page: number; pageSize: number },
): Promise<InventoryStockAge> =>
  withDb(async db =>
    listStockAge(db, await invitationScopeFor(db, userId), paging),
  );

export const loadMovementHistory = (
  userId: string,
  filter: MovementFilter,
): Promise<MovementPage> =>
  withDb(async db =>
    listMovementHistory(db, await invitationScopeFor(db, userId), filter),
  );

// Enters the opening stock of items never counted (Admin only; T-74, Q-STK-7).
export const postBulkOpeningCountRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = bulkOpeningCountInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(
        { error: 'Check the counts: whole numbers of 0 or more' },
        400,
      );

    const result = await withDb(async db =>
      postBulkOpeningCount(
        db,
        await invitationScopeFor(db, userId),
        parsed.data,
      ),
    );
    return json(result, 201);
  });
