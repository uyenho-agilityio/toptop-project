import 'server-only';

import { z } from 'zod';
import type { BusinessScope, OrderDetail } from '@/types';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { loadOrderDetail } from './order-detail';
import { isBusinessPermitted } from './permissions';

// The order detail read (T-55). Like the order list (T-54), the Sales module check runs
// here: a person without the Sales grant is refused (403).

export class OrderDetailForbiddenError extends Error {
  constructor() {
    super('The Sales module is not open for this account');
    this.name = 'OrderDetailForbiddenError';
  }
}

/** One order for a scope; refuses a scope without the Sales grant. Null when not found. */
export const loadOrderDetailForScope = async (
  db: TenantDatabase,
  scope: BusinessScope,
  orderId: string,
): Promise<OrderDetail | null> => {
  const canReadSales = await isBusinessPermitted(db, scope, {
    module: 'sales',
  });
  if (!canReadSales) throw new OrderDetailForbiddenError();
  return loadOrderDetail(db, scope, orderId);
};

const withDb = <T>(run: (db: ReturnType<typeof createDb>) => Promise<T>) => {
  const env = getServerEnv();
  return run(createDb(env.DATABASE_URL));
};

/** One order of the signed-in person's Business. */
export const loadOrderDetailForUser = (
  userId: string,
  orderId: string,
): Promise<OrderDetail | null> =>
  withDb(async db =>
    loadOrderDetailForScope(db, await invitationScopeFor(db, userId), orderId),
  );

// Answers the order route: 403 without the Sales grant, 404 for a missing or non-uuid id.
const answer = async (run: () => Promise<Response>): Promise<Response> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof OrderDetailForbiddenError)
      return Response.json({ error: error.message }, { status: 403 });
    throw error;
  }
};

export const getOrderDetailRoute = (userId: string, orderId: string) =>
  answer(async () => {
    const id = z.uuid().safeParse(orderId);
    const detail = id.success
      ? await loadOrderDetailForUser(userId, id.data)
      : null;
    if (!detail)
      return Response.json({ error: 'Order not found' }, { status: 404 });
    return Response.json(detail);
  });
