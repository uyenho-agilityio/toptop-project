import {
  CONNECTION_NOTICES,
  type ConnectionNotice,
  type ConnectionStatus,
  REFRESH_WINDOW_MS,
} from '@/constants';
import type { PlatformShopChoice, Variant } from '@/types';

// Pure rules of platform connections (T-31A, spec m2-shops-connections).

// Whether an access token must be renewed now: it expires within the refresh
// window, or its expiry is unknown (Q-CON-2).
export const isRefreshDue = (
  tokenExpiresAt: Date | null,
  now: Date,
  windowMs: number = REFRESH_WINDOW_MS,
): boolean =>
  tokenExpiresAt === null ||
  tokenExpiresAt.getTime() - now.getTime() <= windowMs;

// Whether an authorization `state` has passed its expiry (10 minutes, spec).
export const isAuthorizationExpired = (expiresAt: Date, now: Date): boolean =>
  now.getTime() >= expiresAt.getTime();

// The row action of a shop, from its connection status (spec, "Connection status
// per shop"). A shop with no connection row is "not connected".
export const connectionActionFor = (
  status: ConnectionStatus | null,
): 'connect' | 'reconnect' | 'disconnect' => {
  if (status === 'connected') return 'disconnect';
  if (status === 'expired' || status === 'error') return 'reconnect';
  return 'connect';
};

// The color of a shop's connection badge (docs/design/ui-ux.md: status colors only
// mean status). A valid connection is good, an expired one needs attention, a
// failed one is bad; a shop never connected or disconnected is neutral.
export const connectionBadgeVariant = (
  status: ConnectionStatus | null,
): Variant => {
  if (status === 'connected') return 'success';
  if (status === 'expired') return 'warning';
  if (status === 'error') return 'error';
  return 'secondary';
};

// The platform shops the Admin may pick from a returned list (Q-CON-5, Q-CON-7).
// A reconnect may only return the platform shop of the last connection; a
// different one is refused, so the list is then empty.
export const platformShopsToOffer = (
  previousExternalShopId: string | null,
  shops: readonly PlatformShopChoice[],
): PlatformShopChoice[] =>
  previousExternalShopId === null
    ? [...shops]
    : shops.filter(shop => shop.externalShopId === previousExternalShopId);

// Reads the `connection` query value of the Shops page; anything unknown is ignored.
export const parseConnectionNotice = (
  value: string | undefined,
): ConnectionNotice | null =>
  CONNECTION_NOTICES.find(notice => notice === value) ?? null;

// The API path that starts a connection for one shop.
export const connectionStartPath = (shopId: string): string =>
  `/api/shops/${encodeURIComponent(shopId)}/connection/start`;
