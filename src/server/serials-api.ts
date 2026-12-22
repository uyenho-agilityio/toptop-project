import 'server-only';

import { z } from 'zod';
import { assignSerialsInputSchema, lookupSerialQuerySchema } from '@/schemas';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  assignSerialsFor,
  hasSerialProductsFor,
  listWaitingSerialLinesFor,
  lookupSerialFor,
  SerialError,
} from './serials';

// The serial API (T-136). Each function runs for an account that has passed its route's
// permission check; it resolves the caller's Business and turns errors into HTTP responses.

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SerialError)
      return json({ error: error.message }, error.status);
    if (error instanceof ModuleAccessError)
      return json({ error: error.message }, error.status);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

// Looks up one serial in the caller's Business (Q-TRK-5).
export const lookupSerialRoute = (userId: string, request: Request) =>
  answer(async () => {
    const parsed = lookupSerialQuerySchema.safeParse({
      serial: new URL(request.url).searchParams.get('serial') ?? '',
    });
    if (!parsed.success)
      return json({ error: 'Enter a serial to look up' }, 400);

    const found = await withDb(async db =>
      lookupSerialFor(
        db,
        await invitationScopeFor(db, userId),
        parsed.data.serial,
      ),
    );
    if (!found)
      return json({ error: 'Serial not found in this Business' }, 404);
    return json(found);
  });

// Links the serials to one order line at packing (Q-TRK-5).
export const assignSerialsRoute = (
  userId: string,
  orderLineId: string,
  request: Request,
) =>
  answer(async () => {
    if (!z.uuid().safeParse(orderLineId).success)
      return json({ error: 'Order line not found' }, 404);
    const parsed = assignSerialsInputSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json({ error: parsed.error.issues[0]?.message }, 400);

    await withDb(async db =>
      assignSerialsFor(
        db,
        await invitationScopeFor(db, userId),
        orderLineId,
        parsed.data,
      ),
    );
    return json({ id: orderLineId, assigned: parsed.data.serials.length });
  });

// The order lines still missing serials, for the Inventory tab (Q-TRK-5).
export const listWaitingSerialsRoute = (userId: string) =>
  answer(async () => {
    const lines = await withDb(async db =>
      listWaitingSerialLinesFor(db, await invitationScopeFor(db, userId)),
    );
    const units = lines.reduce((total, line) => total + line.unassigned, 0);
    return json({ lines, units });
  });

// Whether the Business has a product that tracks serials: the serial box is shown only then.
export const loadHasSerialProducts = (userId: string) =>
  withDb(async db =>
    hasSerialProductsFor(db, await invitationScopeFor(db, userId)),
  );
