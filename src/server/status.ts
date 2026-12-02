import 'server-only';

import { eq } from 'drizzle-orm';
import { STATUS_ACTION, STATUS_ACTIVE, STATUS_SUSPENDED } from '@/constants';
import type { StatusChangeInput } from '@/schemas';
import type { TenantDatabase } from './database';
import { organization, systemAuditLog, user } from './database/tables';

// Account and Business status (T-125, spec m1-system-admin, Q-SYS-5). Only the
// System Admin changes a status. "Lock" and "deactivate" suspend; "unlock"
// activates. Nothing is deleted: a suspended account or Business keeps its rows,
// and `hasAccess` blocks it on the next request. Like `createBusiness`, this
// runs in the auth layer (decision D-1), so it does not use `withBusiness`.

// A refused status change, with the HTTP status the API answers.
export class StatusError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'StatusError';
  }
}

export type StatusChange = {
  /** The System Admin's user id, recorded in the log. */
  actorUserId: string;
  /** Whether the caller is the System Admin (spec Q-SYS-1). */
  isSystemAdmin: boolean;
  status: StatusChangeInput['status'];
};

export type AccountStatusChange = StatusChange & { userId: string };
export type BusinessStatusChange = StatusChange & { businessId: string };

const assertSystemAdmin = (isSystemAdmin: boolean) => {
  if (!isSystemAdmin)
    throw new StatusError(403, 'Only the System Admin can change a status');
};

// Changes an account's status and logs it. The System Admin cannot suspend
// their own account (spec edge case). A status the account already has is not
// a change: nothing is written and nothing is logged.
export const changeAccountStatus = (
  db: TenantDatabase,
  { actorUserId, isSystemAdmin, userId, status }: AccountStatusChange,
): Promise<void> =>
  db.transaction(async tx => {
    assertSystemAdmin(isSystemAdmin);
    if (userId === actorUserId && status === STATUS_SUSPENDED)
      throw new StatusError(
        409,
        'The System Admin cannot suspend their own account',
      );

    const [current] = await tx
      .select({ status: user.status })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!current) throw new StatusError(404, 'Account not found');
    if (current.status === status) return;

    await tx.update(user).set({ status }).where(eq(user.id, userId));
    await tx.insert(systemAuditLog).values({
      actorUserId,
      action:
        status === STATUS_ACTIVE
          ? STATUS_ACTION.accountActivated
          : STATUS_ACTION.accountSuspended,
      targetType: 'user',
      targetId: userId,
      businessId: null,
    });
  });

// Changes a Business's status and logs it. The Business's accounts keep their
// own status: suspending a Business does not suspend its Users' accounts (spec
// edge case). A status the Business already has writes nothing.
export const changeBusinessStatus = (
  db: TenantDatabase,
  { actorUserId, isSystemAdmin, businessId, status }: BusinessStatusChange,
): Promise<void> =>
  db.transaction(async tx => {
    assertSystemAdmin(isSystemAdmin);

    const [current] = await tx
      .select({ status: organization.status })
      .from(organization)
      .where(eq(organization.id, businessId))
      .limit(1);
    if (!current) throw new StatusError(404, 'Business not found');
    if (current.status === status) return;

    await tx
      .update(organization)
      .set({ status })
      .where(eq(organization.id, businessId));
    await tx.insert(systemAuditLog).values({
      actorUserId,
      action:
        status === STATUS_ACTIVE
          ? STATUS_ACTION.businessActivated
          : STATUS_ACTION.businessSuspended,
      targetType: 'business',
      targetId: businessId,
      businessId,
    });
  });
