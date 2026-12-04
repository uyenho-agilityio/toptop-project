import 'server-only';

import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';
import { SAMPLE_ACCOUNTS } from '@/constants';

// Test-only sign-in (Q-SEED-3): it signs in as a sample account without Google.
// It is registered only when a test passes `testSignIn` to createAuth. No
// environment variable or NODE_ENV value turns it on, so the app never has it.
export const DEV_SIGN_IN_PATH = '/dev/sign-in';

const devSignInBody = z.object({ email: z.email() });

// Better Auth plugin: creates a session for a sample account and sets its
// cookie. Any other email is 404, so the endpoint cannot sign in a real person.
export const devSignInPlugin = () =>
  ({
    id: 'dev-sign-in',
    endpoints: {
      devSignIn: createAuthEndpoint(
        DEV_SIGN_IN_PATH,
        { method: 'POST', body: devSignInBody },
        async ctx => {
          const isSample = SAMPLE_ACCOUNTS.some(
            account => account.email === ctx.body.email,
          );
          const found = isSample
            ? await ctx.context.internalAdapter.findUserByEmail(ctx.body.email)
            : null;
          if (!found)
            throw new APIError('NOT_FOUND', {
              message: 'Not a sample account.',
            });

          const session = await ctx.context.internalAdapter.createSession(
            found.user.id,
          );
          if (!session)
            throw new APIError('INTERNAL_SERVER_ERROR', {
              message: 'Failed to create session.',
            });
          await setSessionCookie(ctx, { session, user: found.user });
          return ctx.json({ ok: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
