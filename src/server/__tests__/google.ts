import 'server-only';

import { vi } from 'vitest';
import type { createAuth } from '../auth';

type Auth = ReturnType<typeof createAuth>;

export const BASE_URL = 'http://localhost:3000';

export const testEnv = {
  DATABASE_URL: 'postgres://unused',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BUYER_KEY_SECRET: 'k'.repeat(32),
  BETTER_AUTH_URL: BASE_URL,
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  SYSTEM_ADMIN_EMAIL: 'system-admin@example.com',
};

const base64url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

// Replaces only Google's token endpoint (the network): the code exchange
// answers with an id token for `email`, as Google does after consent.
export const fakeGoogleAccount = (email: string, isEmailVerified = true) => {
  const idToken = [
    base64url({ alg: 'RS256', typ: 'JWT' }),
    base64url({
      iss: 'https://accounts.google.com',
      sub: `google-${email}`,
      email,
      email_verified: isEmailVerified,
      name: email.split('@')[0],
    }),
    'signature',
  ].join('.');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        access_token: 'google-access-token',
        id_token: idToken,
        token_type: 'Bearer',
        expires_in: 3600,
      }),
    ),
  );
};

// Joins the `name=value` parts of Set-Cookie headers into a Cookie header.
export const cookieHeader = (response: Response, previous = '') =>
  [
    previous,
    ...response.headers
      .getSetCookie()
      .map(cookie => cookie.split(';')[0])
      .filter(pair => !pair.endsWith('=')),
  ]
    .filter(Boolean)
    .join('; ');

export const startGoogleSignIn = (auth: Auth, ip = '203.0.113.1') =>
  auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: BASE_URL,
        'cf-connecting-ip': ip,
      },
      body: JSON.stringify({
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: '/sign-in',
      }),
    }),
  );

// The whole browser round trip: start, come back from Google with a code.
export const signInWithGoogle = async (
  auth: Auth,
  email: string,
  isEmailVerified = true,
  ip = '203.0.113.1',
) => {
  fakeGoogleAccount(email, isEmailVerified);
  const started = await startGoogleSignIn(auth, ip);
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get('state') ?? '';
  return auth.handler(
    new Request(
      `${BASE_URL}/api/auth/callback/google?code=google-code&state=${state}`,
      {
        headers: {
          cookie: cookieHeader(started),
          'cf-connecting-ip': ip,
        },
      },
    ),
  );
};
