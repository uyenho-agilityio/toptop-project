import 'server-only';

import { z } from 'zod';
import {
  createInventoryItemInputSchema,
  updateInventoryItemInputSchema,
} from '@/schemas';
import type { InventoryListFilter } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { InvitationError, invitationScopeFor } from './invitations';
import {
  createInventoryItem,
  InventoryItemError,
  listInventoryItems,
  updateInventoryItem,
} from './inventory-items';
import { LotError } from './lots';
import { ModuleAccessError } from './module-access';

// The inventory item API (T-64). Each function runs for an account that has passed
// its route's permission check; it resolves the caller's Business, runs the service
// and turns its errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof InventoryItemError)
      return json({ error: error.message, reason: error.reason }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    if (error instanceof LotError)
      return json({ error: error.message, reason: error.reason }, error.status);
    if (error instanceof InvitationError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// The Inventory list for the page. The page reads the filters from the URL and
// passes them in; the list needs the `inventory` permission (checked in the service).
export const loadInventoryPage = (
  userId: string,
  filter: InventoryListFilter = {},
) =>
  withDb(async db =>
    listInventoryItems(db, await invitationScopeFor(db, userId), filter),
  );

// Adds an item (Admin only). The body is validated with the same schema as the form;
// a value the schema refuses answers 400.
export const createInventoryItemRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = createInventoryItemInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: 'Check the item: a value is not valid' }, 400);

    const item = await withDb(async db =>
      createInventoryItem(
        db,
        await invitationScopeFor(db, userId),
        parsed.data,
      ),
    );
    return json(item, 201);
  });

// Changes or deactivates one item (Admin only). An id that is not a UUID is not an item.
export const updateInventoryItemRoute = (
  userId: string,
  itemId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(itemId).success)
      return json({ error: 'Item not found' }, 404);
    // The Admin's confirmation of a deactivation that a platform link uses (Q9) is not an item
    // field: it is taken out of the body before the item schema checks the rest.
    const { confirmLinkedDeactivation, ...body } =
      (await request.json().catch(() => null)) ?? {};
    const parsed = updateInventoryItemInputSchema.safeParse(body);
    if (!parsed.success)
      return json({ error: 'Check the item: a value is not valid' }, 400);

    const item = await withDb(async db =>
      updateInventoryItem(
        db,
        await invitationScopeFor(db, userId),
        itemId,
        parsed.data,
        { confirmLinkedDeactivation: confirmLinkedDeactivation === true },
      ),
    );
    return json(item);
  });
