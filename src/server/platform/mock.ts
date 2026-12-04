import 'server-only';

import {
  MOCK_AUTHORIZE_PATH,
  MOCK_REFRESH_TOKEN_MS,
  MOCK_SHORT_TOKEN_MS,
  MOCK_STANDARD_TOKEN_MS,
  type ShopPlatformCode,
} from '@/constants';
import {
  PlatformError,
  type PlatformAdapter,
  type PlatformTokens,
} from './types';

// The mock platform (Q-CON-1, mode `mock`): a fake authorization page in the app
// and tokens made here. It makes no network call and needs no seller account.
// The code the fake page returns says what to answer (how many shops, which
// token lifetime), so tests and the page can reach each case.

export type MockCodeOptions = {
  shops: 1 | 2;
  lifetime: 'standard' | 'short';
};

// The code is base64url JSON of the options. It carries no secret.
export const mockCode = (options: MockCodeOptions): string =>
  Buffer.from(JSON.stringify(options)).toString('base64url');

const readCode = (code: string): MockCodeOptions => {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(code, 'base64url').toString(),
    );
    if (
      typeof value === 'object' &&
      value !== null &&
      'shops' in value &&
      'lifetime' in value &&
      (value.shops === 1 || value.shops === 2) &&
      (value.lifetime === 'standard' || value.lifetime === 'short')
    )
      return { shops: value.shops, lifetime: value.lifetime };
  } catch {
    // Not a mock code: refused below.
  }
  throw new PlatformError(
    'invalid_code',
    'The mock platform did not issue this code',
  );
};

const isMockRefreshToken = (token: string): boolean =>
  token.startsWith('mock-refresh-');

const lifetimeOfRefresh = (token: string): 'standard' | 'short' =>
  token.startsWith('mock-refresh-short-') ? 'short' : 'standard';

const tokensFor = (
  now: Date,
  lifetime: 'standard' | 'short',
): PlatformTokens => {
  const id = crypto.randomUUID();
  const accessLifetime =
    lifetime === 'short' ? MOCK_SHORT_TOKEN_MS : MOCK_STANDARD_TOKEN_MS;
  return {
    accessToken: `mock-access-${id}`,
    refreshToken: `mock-refresh-${lifetime}-${id}`,
    accessTokenExpiresAt: new Date(now.getTime() + accessLifetime),
    refreshTokenExpiresAt: new Date(now.getTime() + MOCK_REFRESH_TOKEN_MS),
    scopes: ['shop.read'],
  };
};

export const createMockAdapter = (
  platform: ShopPlatformCode,
): PlatformAdapter => ({
  platform,
  authorizeUrl: state =>
    `${MOCK_AUTHORIZE_PATH}?state=${encodeURIComponent(state)}`,

  exchangeCode: async (code, now) => {
    const options = readCode(code);
    const shops = Array.from({ length: options.shops }, (_, index) => ({
      externalShopId: `${platform}-${index + 1}`,
      externalShopName: `Mock shop ${index + 1}`,
    }));
    return { shops, tokens: tokensFor(now, options.lifetime) };
  },

  refresh: async (refreshToken, now) => {
    if (!isMockRefreshToken(refreshToken))
      throw new PlatformError(
        'refused',
        'The mock platform refused the renewal',
      );
    return tokensFor(now, lifetimeOfRefresh(refreshToken));
  },

  revoke: async token => {
    if (!token.startsWith('mock-'))
      throw new PlatformError(
        'refused',
        'The mock platform refused the revoke',
      );
  },
});
