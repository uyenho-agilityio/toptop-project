import 'server-only';

import { and, eq } from 'drizzle-orm';
import {
  APP_MODULES,
  MODULE_ACCESS_LEVEL,
  USER_HIDDEN_MODULES,
} from '@/constants';
import type { ModuleAccessInput } from '@/schemas';
import type {
  BusinessScope,
  MemberAccess,
  ModuleCode,
  WorkspaceRole,
} from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { recordChange } from './change-log';
import { member, memberPermission } from './database/tables';

// Per-module access of a User (T-13, spec Q-AUTH-2). Every function runs inside
// `withBusiness`, so it only sees the caller's Business. An Admin has every
// module from the role; a User has a `view` row per granted module, and no row
// means No Access. Tax is never granted to a User (T-16).

// A refused access request, with the HTTP status the API answers.
export class ModuleAccessError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Context = BusinessContext;

const isUserHidden = (module: ModuleCode) =>
  (USER_HIDDEN_MODULES as readonly string[]).includes(module);

// The caller's own membership in the Business, or `undefined`.
const findSelf = async ({ tx, businessId, userId }: Context) => {
  const [row] = await tx
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(
      and(eq(member.organizationId, businessId), eq(member.userId, userId)),
    )
    .limit(1);
  return row ? { id: row.id, role: row.role as WorkspaceRole } : undefined;
};

// A member of the caller's Business by id. Another Business's member is not found.
const findMember = async ({ tx, businessId }: Context, memberId: string) => {
  const [row] = await tx
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, businessId), eq(member.id, memberId)))
    .limit(1);
  return row ? { id: row.id, role: row.role as WorkspaceRole } : undefined;
};

// The level a member has for a module: `view` when a grant row exists, else `none`.
const levelOf = async (
  { tx, businessId }: Context,
  memberId: string,
  module: ModuleCode,
) => {
  const [row] = await tx
    .select({ levelCode: memberPermission.levelCode })
    .from(memberPermission)
    .where(
      and(
        eq(memberPermission.businessId, businessId),
        eq(memberPermission.memberId, memberId),
        eq(memberPermission.moduleCode, module),
      ),
    )
    .limit(1);
  return row ? MODULE_ACCESS_LEVEL.view : MODULE_ACCESS_LEVEL.none;
};

// Only an Admin changes or reads module access (Q-AUTH-2: a User has no say in access).
export const assertAdmin = async (context: Context) => {
  const self = await findSelf(context);
  if (self?.role !== 'admin')
    throw new ModuleAccessError(403, 'Only an Admin can manage module access');
};

// Whether the caller is an Admin of the Business (role read on each request).
export const isAdmin = async (context: Context): Promise<boolean> =>
  (await findSelf(context))?.role === 'admin';

// The check every module route calls (T-14 uses it too): may the caller open
// this module now? Read on each request, so a change applies at once (spec T-13).
export const canOpenModule = async (
  context: Context,
  module: ModuleCode,
): Promise<boolean> => {
  const self = await findSelf(context);
  if (!self) return false;
  if (self.role === 'admin') return true;
  if (isUserHidden(module)) return false;

  const [grant] = await context.tx
    .select({ id: memberPermission.id })
    .from(memberPermission)
    .where(
      and(
        eq(memberPermission.businessId, context.businessId),
        eq(memberPermission.memberId, self.id),
        eq(memberPermission.moduleCode, module),
        eq(memberPermission.levelCode, MODULE_ACCESS_LEVEL.view),
      ),
    )
    .limit(1);
  return grant !== undefined;
};

// The modules a member may open, in menu order (Admin: all of them, Tax included).
export const getMemberModules = async (
  context: Context,
  memberId: string,
): Promise<MemberAccess> => {
  await assertAdmin(context);
  const target = await findMember(context, memberId);
  if (!target) throw new ModuleAccessError(404, 'Member not found');
  if (target.role === 'admin')
    return { memberId, role: 'admin', modules: [...APP_MODULES] };

  const rows = await context.tx
    .select({ moduleCode: memberPermission.moduleCode })
    .from(memberPermission)
    .where(
      and(
        eq(memberPermission.businessId, context.businessId),
        eq(memberPermission.memberId, memberId),
        eq(memberPermission.levelCode, MODULE_ACCESS_LEVEL.view),
      ),
    );
  const granted = rows.map(row => row.moduleCode);
  return { memberId, role: 'user', modules: modulesOf('user', granted) };
};

// The modules a role may open, in menu order: an Admin has all of them; a User
// has the granted ones, never Tax.
export const modulesOf = (
  role: WorkspaceRole,
  granted: readonly string[],
): ModuleCode[] => {
  if (role === 'admin') return [...APP_MODULES];
  return APP_MODULES.filter(
    module => granted.includes(module) && !isUserHidden(module),
  );
};

// Grants View on a module, or removes the grant for No Access (T-13). Changing
// an Admin is refused, since an Admin's modules come from the role (409).
// Returns the member's modules after the change.
export const setModuleAccess = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: ModuleAccessInput & { memberId: string },
): Promise<MemberAccess> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const { memberId, module, level } = input;

    const target = await findMember(context, memberId);
    if (!target) throw new ModuleAccessError(404, 'Member not found');
    if (target.role === 'admin')
      throw new ModuleAccessError(
        409,
        'An Admin has every module. Its access cannot change.',
      );
    if (isUserHidden(module))
      throw new ModuleAccessError(400, 'Tax cannot be granted to a User');
    const before = await levelOf(context, memberId, module);

    if (level === MODULE_ACCESS_LEVEL.view) {
      await context.tx
        .insert(memberPermission)
        .values({
          businessId: context.businessId,
          memberId,
          moduleCode: module,
          levelCode: MODULE_ACCESS_LEVEL.view,
        })
        .onConflictDoUpdate({
          target: [memberPermission.memberId, memberPermission.moduleCode],
          set: {
            levelCode: MODULE_ACCESS_LEVEL.view,
            updatedAt: new Date(),
          },
        });
    } else {
      await context.tx
        .delete(memberPermission)
        .where(
          and(
            eq(memberPermission.businessId, context.businessId),
            eq(memberPermission.memberId, memberId),
            eq(memberPermission.moduleCode, module),
          ),
        );
    }

    if (before !== level)
      await recordChange(context, {
        action: 'member.access_changed',
        recordType: 'member',
        recordId: memberId,
        before: { module, level: before },
        after: { module, level },
      });

    return getMemberModules(context, memberId);
  });
