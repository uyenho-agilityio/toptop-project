import type { ShopPlatformCode } from '@/constants';
import type { PlatformShopChoice } from '@/types';

// The adapter shape of every platform (spec Q-CON-1): one shape for TikTok Shop,
// Shopee and the mock. The rest of the app only sees this shape.

export type PlatformTokens = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
  scopes: string[];
};

export type PlatformAuthorization = {
  shops: PlatformShopChoice[];
  tokens: PlatformTokens;
};

// `refresh_expired`: the refresh token is expired or revoked, the Admin must
// reconnect. `refused`: the platform refused the request. `invalid_code`: the
// authorization code is not one the platform issued. `unavailable`: a network or
// platform failure, retried on the next run.
export type PlatformErrorKind =
  'refresh_expired' | 'refused' | 'invalid_code' | 'unavailable';

export class PlatformError extends Error {
  constructor(
    public readonly kind: PlatformErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export type PlatformAdapter = {
  platform: ShopPlatformCode;
  // Where the Admin goes to approve the shop; the state comes back in the callback.
  authorizeUrl: (state: string) => string;
  exchangeCode: (code: string, now: Date) => Promise<PlatformAuthorization>;
  refresh: (refreshToken: string, now: Date) => Promise<PlatformTokens>;
  revoke: (token: string) => Promise<void>;
};
