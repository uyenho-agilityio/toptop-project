import 'server-only';

import { and, eq } from 'drizzle-orm';
import { claimMarkInputSchema } from '@/schemas';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { claim, salesOrder } from './database/tables';
import { recordChange } from './change-log';
import { assertAdmin } from './module-access';

// The Admin's claimed mark (T-143, spec Q-CLM-3). Only an Admin marks or unmarks an order, and
// only a return or failed-delivery order can be claimed. Each real change is logged; marking an
// order that is already claimed changes nothing and logs nothing.

export class ClaimMarkError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404,
  ) {
    super(message);
    this.name = 'ClaimMarkError';
  }
}

type Tx = BusinessContext['tx'];

// The order of the Business, and only if it can be claimed (its outcome is return or failed
// delivery). Another Business's order is not found.
const claimableOrder = async (tx: Tx, businessId: string, orderId: string) => {
  const [order] = await tx
    .select({ id: salesOrder.id, outcome: salesOrder.outcome })
    .from(salesOrder)
    .where(
      and(eq(salesOrder.businessId, businessId), eq(salesOrder.id, orderId)),
    );
  if (!order) throw new ClaimMarkError('Order not found', 404);
  if (order.outcome !== 'return_refund' && order.outcome !== 'failed_delivery')
    throw new ClaimMarkError(
      'Only a return or a failed delivery can be claimed',
      400,
    );
  return order;
};

/** Marks the order claimed (Admin only). Returns true when the mark was new. */
export const markClaimed = (
  db: TenantDatabase,
  scope: BusinessScope,
  orderId: string,
  note: string | null,
): Promise<boolean> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const { tx, businessId, userId } = context;
    const input = claimMarkInputSchema.parse({
      claimed: true,
      note: note ?? undefined,
    });
    await claimableOrder(tx, businessId, orderId);

    const created = await tx
      .insert(claim)
      .values({
        businessId,
        salesOrderId: orderId,
        claimedAt: new Date(),
        claimedBy: userId,
        note: input.note ?? null,
      })
      .onConflictDoNothing({ target: [claim.businessId, claim.salesOrderId] })
      .returning({ id: claim.id });
    if (created.length === 0) return false;

    await recordChange(context, {
      action: 'claim.mark',
      recordType: 'claim',
      recordId: orderId,
      after: { claimed: true, note: input.note ?? null },
    });
    return true;
  });

/** Removes the claimed mark (Admin only). Returns true when a mark was removed. */
export const unmarkClaimed = (
  db: TenantDatabase,
  scope: BusinessScope,
  orderId: string,
): Promise<boolean> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const { tx, businessId } = context;
    await claimableOrder(tx, businessId, orderId);

    const removed = await tx
      .delete(claim)
      .where(
        and(eq(claim.businessId, businessId), eq(claim.salesOrderId, orderId)),
      )
      .returning({ id: claim.id });
    if (removed.length === 0) return false;

    await recordChange(context, {
      action: 'claim.unmark',
      recordType: 'claim',
      recordId: orderId,
      before: { claimed: true },
      after: { claimed: false },
    });
    return true;
  });
