import 'server-only';

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { organization } from 'better-auth/plugins';
import { headers } from 'next/headers';
import {
  AUTH_ALLOWED_PATHS,
  NO_ACCESS_ERROR,
  SIGN_IN_RATE_LIMIT,
} from '@/constants';
import type { ServerEnv } from '@/types';
import { isSignIn } from './access';
import { createDb, type TenantDatabase } from './database';
import { getServerEnv } from './env';
import { DEV_SIGN_IN_PATH, devSignInPlugin } from './dev-sign-in';
import { isSystemAdmin } from './system-admin';

// Options for tests only. The app never passes them, so the test sign-in
// endpoint does not exist at runtime, whatever NODE_ENV is set to.
export type AuthOptions = { testSignIn?: boolean };

// Each Business is one Better Auth organization that holds many shops.
// Google is the only sign-in method, and only for invited people (Q-AUTH-1).
export const createAuth = (
  db: TenantDatabase,
  env: ServerEnv,
  options: AuthOptions = {},
) => {
  const isTestSignIn = options.testSignIn === true;
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg' }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    user: {
      // Runs before a new user is created and on every Google sign-in. A
      // refused account gets no user or session row and is sent to the error
      // URL with `?error=no_access`.
      // Only an email Google has verified counts. The configured System Admin
      // signs in without an invitation (T-122).
      validateUserInfo: async ({ user }) => {
        if (
          user.emailVerified === true &&
          user.email &&
          (isSystemAdmin(user.email, env.SYSTEM_ADMIN_EMAIL) ||
            (await isSignIn(db, user.email)))
        )
          return;
        return { error: NO_ACCESS_ERROR };
      },
    },
    // Deny by default (Q-SEC-1): every other Better Auth endpoint is closed.
    hooks: {
      before: createAuthMiddleware(async ctx => {
        const allowed: readonly string[] = isTestSignIn
          ? [...AUTH_ALLOWED_PATHS, DEV_SIGN_IN_PATH]
          : AUTH_ALLOWED_PATHS;
        if (!allowed.includes(ctx.path)) {
          throw new APIError('NOT_FOUND');
        }
      }),
    },
    // Q-SEC-4: 10 sign-in attempts per minute per IP, counted in the database
    // so that every Worker instance shares the count. Over the limit: 429.
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: {
        '/sign-in/*': SIGN_IN_RATE_LIMIT,
        '/callback/*': SIGN_IN_RATE_LIMIT,
      },
    },
    advanced: {
      // Q-SEC-5: the session cookie is HttpOnly, Secure and SameSite=Lax in
      // every environment, localhost included.
      useSecureCookies: true,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
      },
      // Cloudflare sets the client IP in this header and replaces any value
      // the client sent.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    plugins: [
      organization(),
      nextCookies(),
      ...(isTestSignIn ? [devSignInPlugin()] : []),
    ],
  });
};

// One auth instance per request: the Neon Pool is a WebSocket, and Workers do
// not allow reusing I/O objects across requests.
export const getAuth = () => {
  const env = getServerEnv();
  return createAuth(createDb(env.DATABASE_URL), env);
};

// The signed-in session for a server component or route, or null. Reading the
// request headers first makes the page dynamic, so it is never prerendered.
export const getSession = async () => {
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
};
