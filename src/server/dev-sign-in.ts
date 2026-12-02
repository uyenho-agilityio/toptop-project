import 'server-only';

import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';
import { SAMPLE_ACCOUNTS, SAMPLE_BUSINESSES } from '@/constants';
import type { DevAccountOption } from '@/types';

// The dev-only account picker (T-134, Q-SEED-3): it signs in as a sample account
// without Google. It exists only when the picker is enabled, so in production
// the endpoint is not registered and the sample list is never sent.
export const DEV_SIGN_IN_PATH = '/dev/sign-in';

// On only for `next dev` and tests. An unset NODE_ENV counts as off, so a
// deployment that forgets to set it never shows the picker.
export const isDevAccountPickerEnabled = (nodeEnv: string | undefined) =>
  nodeEnv === 'development' || nodeEnv === 'test';

// The sample accounts for the sign-in page, or none when the picker is off.
export const getDevAccounts = (
  nodeEnv: string | undefined = process.env.NODE_ENV,
): DevAccountOption[] => {
  if (!isDevAccountPickerEnabled(nodeEnv)) return [];
  return SAMPLE_ACCOUNTS.map(account => ({
    email: account.email,
    name: account.name,
    role: account.role,
    businessName:
      SAMPLE_BUSINESSES.find(business => business.id === account.businessId)
        ?.name ?? null,
  }));
};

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
