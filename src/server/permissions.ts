import 'server-only';

import { APP_MODULES } from '@/constants';
import type { BusinessScope, ModuleCode, Permission } from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { canOpenModule, isAdmin } from './module-access';

// The permissions that depend on a Business (everything except `system-admin`).
export type BusinessPermission = Exclude<Permission, 'system-admin'>;

// The server-side check of a Business permission (T-14), run on every request
// inside the Business-scoped helper, so it only reads the caller's Business.
// `admin` and `ask-ai` need the Admin role; `{ module }` needs a View grant
// (Tax is never granted to a User). Every data lookup for a module and the
// Ask AI API call this before they read anything (spec Q-AUTH-9).
export const isBusinessPermitted = (
  db: TenantDatabase,
  scope: BusinessScope,
  permission: BusinessPermission,
): Promise<boolean> =>
  withBusiness(db, scope, context => {
    if (permission === 'admin' || permission === 'ask-ai')
      return isAdmin(context);
    return canOpenModule(context, permission.module);
  });

// The modules the caller may open, in menu order (T-14). The shell menu and the
// landing page use it, so a User sees and lands only on granted modules.
export const listPermittedModules = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ModuleCode[]> =>
  withBusiness(db, scope, async context => {
    const allowed: ModuleCode[] = [];
    for (const moduleCode of APP_MODULES) {
      if (await canOpenModule(context, moduleCode)) allowed.push(moduleCode);
    }
    return allowed;
  });
