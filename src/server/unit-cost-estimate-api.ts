import 'server-only';

import { z } from 'zod';
import { createDb, type TenantDatabase } from './database';
import { withBusiness } from './database/scope';
import { getServerEnv } from './env';
import { InvitationError, invitationScopeFor } from './invitations';
import { ModuleAccessError } from './module-access';
import {
  createEstimate,
  editEstimate,
  getEstimateOf,
  UnitCostEstimateError,
} from './unit-cost-estimate';

// The estimated unit cost API (T-157). Reading needs the inventory view; changing it is Admin
// only, checked again inside the service (Q-SEC-1).

const json = (body: unknown, status = 200) => Response.json(body, { status });

const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof UnitCostEstimateError ||
      error instanceof ModuleAccessError ||
      error instanceof InvitationError
    )
      return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return json({ error: 'Enter a whole number of VND, 0 or more' }, 400);
    throw error;
  }
};

const withDb = <T>(run: (db: TenantDatabase) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

export const getUnitCostEstimateRoute = (userId: string, skuId: string) =>
  answer(async () =>
    json(
      await withDb(async db =>
        withBusiness(db, await invitationScopeFor(db, userId), context =>
          getEstimateOf(context, skuId),
        ),
      ),
    ),
  );

export const setUnitCostEstimateRoute = (
  userId: string,
  skuId: string,
  request: Request,
) =>
  answer(async () => {
    const body = await request.json().catch(() => null);
    await withDb(async db =>
      editEstimate(db, await invitationScopeFor(db, userId), {
        skuId,
        unitCost: (body as { unitCost?: unknown } | null)?.unitCost,
      }),
    );
    return json(
      await withDb(async db =>
        withBusiness(db, await invitationScopeFor(db, userId), context =>
          getEstimateOf(context, skuId),
        ),
      ),
    );
  });

export const createUnitCostEstimateRoute = (
  userId: string,
  skuId: string,
  request: Request,
) =>
  answer(async () => {
    const body = await request.json().catch(() => null);
    await withDb(async db =>
      createEstimate(db, await invitationScopeFor(db, userId), {
        skuId,
        unitCost: (body as { unitCost?: unknown } | null)?.unitCost,
      }),
    );
    return json(
      await withDb(async db =>
        withBusiness(db, await invitationScopeFor(db, userId), context =>
          getEstimateOf(context, skuId),
        ),
      ),
      201,
    );
  });
