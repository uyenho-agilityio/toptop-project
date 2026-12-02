import type { ModuleCode, Permission, ShellViewer } from '@/types';
import { getMenu } from './menu';

// The permission rules for what a signed-in person sees and may open (T-14).
// The UI uses them to hide controls and guard routes; the server runs the same
// rules on every request (`isBusinessPermitted`). The System Admin has no
// Business, so it passes only the `system-admin` permission.

type PermissionViewer = Pick<ShellViewer, 'role' | 'modules'> & {
  isSystemAdmin?: boolean;
};

export const isPermitted = (
  viewer: PermissionViewer,
  permission: Permission,
): boolean => {
  if (permission === 'system-admin') return viewer.isSystemAdmin === true;
  if (viewer.isSystemAdmin) return false;
  if (permission === 'admin' || permission === 'ask-ai')
    return viewer.role === 'admin';
  return getMenu(viewer).modules.includes(permission.module);
};

// The first module the person may open, in menu order, or nothing (T-14). A
// route redirects to it, so a person never lands on a module they cannot open.
export const firstAllowedModule = (
  viewer: PermissionViewer,
): ModuleCode | undefined => {
  if (viewer.isSystemAdmin) return undefined;
  return getMenu(viewer).modules[0];
};

// Where a route sends a person who may not open the module in the URL (T-16).
// `null` when the module may be opened, the first allowed module otherwise, and
// `undefined` when the person has no module at all. A User never gets Tax in
// `allowed`, so a Tax URL always redirects them.
export const getModuleRedirect = (
  allowed: readonly ModuleCode[],
  module: ModuleCode,
): ModuleCode | null | undefined => {
  if (allowed.includes(module)) return null;
  return allowed[0];
};

// Whether a person may change Business data: add, edit, delete or import (T-15).
// Only an Admin may; a User is view-only and the System Admin has no Business.
// Every edit control calls this rule, and the API checks the same `admin`
// permission on each write.
export const isEdit = (viewer: PermissionViewer): boolean =>
  isPermitted(viewer, 'admin');
