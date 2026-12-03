import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import { MODULE_ACCESS_LEVEL } from '@/constants';
import type { MemberView, WorkspaceRole } from '@/types';
import type { BusinessContext } from './database';
import { member, memberPermission, user } from './database/tables';
import { recordChange } from './change-log';
import { assertAdmin, ModuleAccessError, modulesOf } from './module-access';

// Member management for an Admin (T-18). Every function runs inside
// `withBusiness`, so it only sees the caller's Business.

type Context = BusinessContext;

// The members of the Business with their role and modules, oldest first (Admin only).
export const listMembers = async (context: Context): Promise<MemberView[]> => {
  await assertAdmin(context);
  const rows = await context.tx
    .select({
      id: member.id,
      role: member.role,
      name: user.name,
      email: user.email,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, context.businessId))
    .orderBy(asc(member.createdAt));

  const grants = await context.tx
    .select({
      memberId: memberPermission.memberId,
      moduleCode: memberPermission.moduleCode,
    })
    .from(memberPermission)
    .where(
      and(
        eq(memberPermission.businessId, context.businessId),
        eq(memberPermission.levelCode, MODULE_ACCESS_LEVEL.view),
      ),
    );

  return rows.map(row => {
    const granted = grants
      .filter(grant => grant.memberId === row.id)
      .map(grant => grant.moduleCode);
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role as WorkspaceRole,
      modules: modulesOf(row.role as WorkspaceRole, granted),
    };
  });
};

// Removes a User from the Business (T-18, Q-AUTH-7). Its grants go with the
// member row (cascade), and the next request finds no membership, so the person
// is blocked at once. An Admin cannot be removed here (409).
export const removeMember = async (
  context: Context,
  memberId: string,
): Promise<void> => {
  await assertAdmin(context);
  const [target] = await context.tx
    .select({ id: member.id, role: member.role, email: user.email })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(
      and(
        eq(member.organizationId, context.businessId),
        eq(member.id, memberId),
      ),
    )
    .limit(1);
  if (!target) throw new ModuleAccessError(404, 'Member not found');
  if (target.role === 'admin')
    throw new ModuleAccessError(409, 'An Admin cannot be removed');

  await recordChange(context, {
    action: 'member.removed',
    recordType: 'member',
    recordId: memberId,
    before: { email: target.email, role: target.role },
  });

  await context.tx
    .delete(member)
    .where(
      and(
        eq(member.organizationId, context.businessId),
        eq(member.id, memberId),
      ),
    );
};
