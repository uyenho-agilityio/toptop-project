import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { signInPath } from '@/utils';
import type { createAuth } from './auth';

type Auth = ReturnType<typeof createAuth>;

// Sign-out for a Server Action (T-10, design Q14): Better Auth deletes the
// session of the request and `nextCookies()` clears its cookie, then the
// person lands on the sign-in page of the active locale.
export const createSignOut = (auth: Auth) => async () => {
  await auth.api.signOut({ headers: await headers() });
  redirect(signInPath(await getLocale()));
};
