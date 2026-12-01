import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NO_ACCESS_ERROR, UNAUTHORIZED_ERROR } from '@/constants';
import type { AccessStatus } from '@/types';
import { accessRedirect, signInPath } from '@/utils';
import { hasAccess } from './access';
import { createAuth } from './auth';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';

type Auth = ReturnType<typeof createAuth>;
type Session = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

export type AccessResult =
  | { status: Extract<AccessStatus, 'signed_out'>; session: null }
  | { status: Extract<AccessStatus, 'blocked'>; session: Session }
  | { status: Extract<AccessStatus, 'allowed'>; session: Session };

/** What a route handler wrapped by `withAccess` receives: an allowed session. */
export type Access = Extract<AccessResult, { status: 'allowed' }>;

// The server-side access check (T-10): no session -> `signed_out`; a session
// whose account is not active, or not a member of an active Business ->
// `blocked`; otherwise `allowed`. Runs on every request, so a removal or a
// suspension applies on the next one.
export const createAccessCheck =
  (db: TenantDatabase, auth: Auth) =>
  async (requestHeaders: Headers): Promise<AccessResult> => {
    const session = await auth.api.getSession({ headers: requestHeaders });
    if (!session) return { status: 'signed_out', session: null };
    if (!(await hasAccess(db, session.user.id)))
      return { status: 'blocked', session };
    return { status: 'allowed', session };
  };

type AccessCheck = ReturnType<typeof createAccessCheck>;

type RouteHandler<Context> = (
  request: Request,
  context: Context,
  access: Access,
) => Response | Promise<Response>;

// Wraps an API route so that it runs only for an allowed person (T-10, "block
// every other API"): 401 with no session, 403 for a blocked person, and the
// handler is never called in either case. T-14 adds role and module checks.
export const createWithAccess =
  (check: AccessCheck) =>
  <Context>(handler: RouteHandler<Context>) =>
  async (request: Request, context: Context): Promise<Response> => {
    const access = await check(request.headers);
    if (access.status === 'signed_out')
      return Response.json({ error: UNAUTHORIZED_ERROR }, { status: 401 });
    if (access.status === 'blocked')
      return Response.json({ error: NO_ACCESS_ERROR }, { status: 403 });
    return handler(request, context, access);
  };

// One database and auth instance per request (see `getAuth`).
const requestAccessCheck = () => {
  const env = getServerEnv();
  const db = createDb(env.DATABASE_URL);
  return createAccessCheck(db, createAuth(db, env));
};

// Access for the current request, for server components. Reading the request
// headers first makes the page dynamic, so it is never prerendered (and the
// server environment is not needed at build time).
export const getAccess = async () => {
  const requestHeaders = await headers();
  return requestAccessCheck()(requestHeaders);
};

// For a page of the app: anyone who may not see it is redirected (signed
// out -> sign-in, blocked -> no-access page); otherwise the allowed access.
// Called by each page, not the layout: a layout does not run again on a
// client-side navigation (Next.js authentication guide, "Layouts and auth
// checks").
export const requireAccess = async (locale: string): Promise<Access> => {
  const access = await getAccess();
  if (access.status === 'allowed') return access;
  redirect(
    accessRedirect({ status: access.status, locale, isNoAccessPage: false }) ??
      signInPath(locale),
  );
};

// Every non-auth API route is exported as `withAccess(handler)`.
export const withAccess =
  <Context>(handler: RouteHandler<Context>) =>
  async (request: Request, context: Context) =>
    createWithAccess(requestAccessCheck())(handler)(request, context);
