import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  FORBIDDEN_ERROR,
  NO_ACCESS_ERROR,
  UNAUTHORIZED_ERROR,
} from '@/constants';
import type { AccessStatus, ModuleCode, Permission } from '@/types';
import { accessRedirect, signInPath } from '@/utils';
import { hasAccess, isAccountActive, pendingInvitationFor } from './access';
import { createAuth } from './auth';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { invitationScopeFor } from './invitations';
import { isBusinessPermitted, listPermittedModules } from './permissions';
import { isSystemAdmin } from './system-admin';

type Auth = ReturnType<typeof createAuth>;
type Session = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

export type AccessResult =
  | { status: Extract<AccessStatus, 'signed_out'>; session: null }
  | { status: Extract<AccessStatus, 'blocked'>; session: Session }
  | {
      status: Extract<AccessStatus, 'allowed'>;
      session: Session;
      isSystemAdmin: boolean;
    };

/** What a route handler wrapped by `withAccess` receives: an allowed session. */
export type Access = Extract<AccessResult, { status: 'allowed' }>;

// The server-side access check (T-10): no session -> `signed_out`; the
// configured System Admin (T-122) -> `allowed` with no Business needed; a
// session whose account is not active, or not a member of an active Business
// -> `blocked`; otherwise `allowed`. The System Admin is read from the
// configuration on every request, so a changed email takes effect at once.
export const createAccessCheck =
  (db: TenantDatabase, auth: Auth, systemAdminEmail: string | null) =>
  async (requestHeaders: Headers): Promise<AccessResult> => {
    const session = await auth.api.getSession({ headers: requestHeaders });
    if (!session) return { status: 'signed_out', session: null };
    if (isSystemAdmin(session.user.email, systemAdminEmail)) {
      // A suspended System Admin account is blocked too (spec m1-system-admin).
      if (!(await isAccountActive(db, session.user.id)))
        return { status: 'blocked', session };
      return { status: 'allowed', session, isSystemAdmin: true };
    }
    if (!(await hasAccess(db, session.user.id)))
      return { status: 'blocked', session };
    return { status: 'allowed', session, isSystemAdmin: false };
  };

type AccessCheck = ReturnType<typeof createAccessCheck>;

type RouteHandler<Context> = (
  request: Request,
  context: Context,
  access: Access,
) => Response | Promise<Response>;

// Whether an allowed person holds a permission (T-14). The System Admin holds
// only `system-admin`; every Business permission is read from the database on
// each request, so a changed grant applies on the next request (spec T-13).
export type Authorize = (
  access: Access,
  permission: Permission,
) => Promise<boolean>;

// Wraps an API route so that it runs only for an allowed person with the
// permission the route declares (T-14, deny by default): 401 with no session,
// 403 for a blocked person, 403 for a person without the permission. The
// handler is never called in any of these cases.
export const createWithAccess =
  (check: AccessCheck, authorize: Authorize) =>
  <Context>(permission: Permission, handler: RouteHandler<Context>) =>
  async (request: Request, context: Context): Promise<Response> => {
    const access = await check(request.headers);
    if (access.status === 'signed_out')
      return Response.json({ error: UNAUTHORIZED_ERROR }, { status: 401 });
    if (access.status === 'blocked')
      return Response.json({ error: NO_ACCESS_ERROR }, { status: 403 });
    if (!(await authorize(access, permission)))
      return Response.json({ error: FORBIDDEN_ERROR }, { status: 403 });
    return handler(request, context, access);
  };

// The Business permission check for an allowed person. The System Admin has no
// Business, so it passes only `system-admin`.
export const authorizeAccess =
  (db: TenantDatabase): Authorize =>
  async (access, permission) => {
    if (permission === 'system-admin') return access.isSystemAdmin;
    if (access.isSystemAdmin) return false;
    const scope = await invitationScopeFor(db, access.session.user.id);
    return isBusinessPermitted(db, scope, permission);
  };

// One database and auth instance per request (see `getAuth`).
const requestGuard = () => {
  const env = getServerEnv();
  const db = createDb(env.DATABASE_URL);
  return {
    check: createAccessCheck(db, createAuth(db, env), env.SYSTEM_ADMIN_EMAIL),
    authorize: authorizeAccess(db),
  };
};

// Access for the current request, for server components. Reading the request
// headers first makes the page dynamic, so it is never prerendered (and the
// server environment is not needed at build time).
export const getAccess = async () => {
  const requestHeaders = await headers();
  return requestGuard().check(requestHeaders);
};

// The Business of a pending invitation for a blocked person, or `null`. A
// person who was invited but has not accepted yet has no active Business, so
// the no-access page says to accept the invitation instead of only saying
// "no access" (T-12). Any other access status gets `null`.
export const getPendingInvitation = async (
  access: AccessResult,
): Promise<{ businessName: string } | null> => {
  if (access.status !== 'blocked') return null;
  const env = getServerEnv();
  return pendingInvitationFor(
    createDb(env.DATABASE_URL),
    access.session.user.email,
    new Date(),
  );
};

// Whether an allowed person holds a permission, for a page (T-14).
export const hasPermission = async (
  access: Access,
  permission: Permission,
): Promise<boolean> => {
  const env = getServerEnv();
  return authorizeAccess(createDb(env.DATABASE_URL))(access, permission);
};

// The modules an allowed person may open, in menu order (T-14). The System
// Admin has no Business, so it gets none.
export const permittedModulesFor = async (
  access: Access,
): Promise<ModuleCode[]> => {
  if (access.isSystemAdmin) return [];
  const env = getServerEnv();
  const db = createDb(env.DATABASE_URL);
  const scope = await invitationScopeFor(db, access.session.user.id);
  return listPermittedModules(db, scope);
};

// For a page of the app: anyone who may not see it is redirected (signed
// out -> sign-in, blocked -> no-access page); otherwise the allowed access.
// Called by each page, not the layout: a layout does not run again on a
// client-side navigation (Next.js authentication guide, "Layouts and auth
// checks").
export const requireAccess = async (): Promise<Access> => {
  const access = await getAccess();
  if (access.status === 'allowed') return access;
  redirect(
    accessRedirect({ status: access.status, isNoAccessPage: false }) ??
      signInPath(),
  );
};

// Every non-auth API route is exported as `withAccess(permission, handler)`.
// The permission is required, so a route cannot be written without one.
export const withAccess =
  <Context>(permission: Permission, handler: RouteHandler<Context>) =>
  async (request: Request, context: Context) => {
    const { check, authorize } = requestGuard();
    return createWithAccess(check, authorize)(permission, handler)(
      request,
      context,
    );
  };
