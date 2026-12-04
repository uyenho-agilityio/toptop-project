// Platform connections (T-31A, spec m2-shops-connections, Q-CON-1 to Q-CON-8).

import type { ShopPlatformCode } from './shop';

// The state of one shop's connection (`platform_connection.status`). A shop with
// no row has never been connected; the UI calls that "not connected".
export const CONNECTION_STATUSES = [
  'connected',
  'expired',
  'error',
  'disconnected',
] as const;

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

// The short cause kept with an `expired` or `error` connection. The UI turns it
// into a sentence from the i18n catalog; the raw platform message is never kept.
export const CONNECTION_ERROR_CODES = [
  'renewal_refused',
  'renewal_failed',
  'authorization_ended',
  'token_unreadable',
] as const;

export type ConnectionErrorCode = (typeof CONNECTION_ERROR_CODES)[number];

// The platforms that can be connected in this version: TikTok Shop (T-31A) and
// Shopee (T-32A). A platform joins by adding its code here; its adapter comes
// from `adapterFor` in src/server/platform.
export const CONNECTABLE_PLATFORMS: readonly ShopPlatformCode[] = [
  'tiktok_shop',
  'shopee',
];

// `off`: no connection can start, the Connect button is disabled with the note
// "not available yet" (Q-CON-1). `mock`: the fake authorization page inside the app.
export const CONNECTION_MODES = ['off', 'mock'] as const;

export type ConnectionMode = (typeof CONNECTION_MODES)[number];

// The authorization `state` is single-use and expires after this long (spec, OAuth).
export const AUTHORIZATION_STATE_TTL_MS = 10 * 60 * 1000;

// The random bytes of a state before it is encoded (at least 32, spec).
export const AUTHORIZATION_STATE_BYTES = 32;

// The refresh job renews every access token that expires within this window (Q-CON-2).
export const REFRESH_WINDOW_MS = 24 * 60 * 60 * 1000;

// Token lifetimes of the mock platform. A short token expires in one minute so
// that refresh and expiry can be tested without a platform (spec, Mock mode).
export const MOCK_STANDARD_TOKEN_MS = 48 * 60 * 60 * 1000;
export const MOCK_SHORT_TOKEN_MS = 60 * 1000;
export const MOCK_REFRESH_TOKEN_MS = 180 * 24 * 60 * 60 * 1000;

// Where the fake authorization page lives, under the app's locale.
export const MOCK_AUTHORIZE_PATH = '/settings/shops/authorize';

// The app's callback that the platform (or the mock page) returns the Admin to.
export const AUTHORIZATION_CALLBACK_PATH = '/api/platform/callback';

// The outcomes of a returned authorization, shown to the Admin as a notice
// (`?connection=` on the Shops page).
export const CONNECTION_NOTICES = [
  'connected',
  'choose',
  'cancelled',
  'failed',
  'different',
  'taken',
  'expired',
] as const;

export type ConnectionNotice = (typeof CONNECTION_NOTICES)[number];

// Path of the bearer secret that the refresh job's caller must send.
export const REFRESH_JOB_PATH = '/api/jobs/refresh-connections';

// Connection rate limits (spec m2-shops-connections, Security baseline). Starting
// a connection: 10 per hour per Admin. The OAuth callback: 20 per minute per IP.
// Over the limit the answer is HTTP 429 (T-31A).
export const CONNECTION_START_RATE_LIMIT = {
  window: 60 * 60,
  max: 10,
} as const;
export const CONNECTION_CALLBACK_RATE_LIMIT = { window: 60, max: 20 } as const;
