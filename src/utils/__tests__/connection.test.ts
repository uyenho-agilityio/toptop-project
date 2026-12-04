import { describe, expect, it } from 'vitest';
import {
  connectionActionFor,
  connectionBadgeVariant,
  connectionStartPath,
  isAuthorizationExpired,
  isRefreshDue,
  parseConnectionNotice,
  platformShopsToOffer,
} from '../connection';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const hoursFromNow = (hours: number) =>
  new Date(NOW.getTime() + hours * 60 * 60 * 1000);

describe('isRefreshDue', () => {
  it('should be due when the access token expires within the next 24 hours', () => {
    expect(isRefreshDue(hoursFromNow(23), NOW)).toBe(true);
  });

  it('should not be due when the access token lasts longer than 24 hours', () => {
    expect(isRefreshDue(hoursFromNow(25), NOW)).toBe(false);
  });

  it('should be due when the access token has already expired', () => {
    expect(isRefreshDue(hoursFromNow(-1), NOW)).toBe(true);
  });

  it('should be due when the expiry is unknown', () => {
    expect(isRefreshDue(null, NOW)).toBe(true);
  });
});

describe('isAuthorizationExpired', () => {
  it('should expire at the exact expiry time', () => {
    expect(isAuthorizationExpired(NOW, NOW)).toBe(true);
  });

  it('should not expire before the expiry time', () => {
    expect(isAuthorizationExpired(hoursFromNow(1), NOW)).toBe(false);
  });
});

describe('connectionActionFor', () => {
  it('should offer Connect when the shop was never connected or was disconnected', () => {
    expect(connectionActionFor(null)).toBe('connect');
    expect(connectionActionFor('disconnected')).toBe('connect');
  });

  it('should offer Reconnect when the authorization ended or the last call failed', () => {
    expect(connectionActionFor('expired')).toBe('reconnect');
    expect(connectionActionFor('error')).toBe('reconnect');
  });

  it('should offer Disconnect while the connection is valid', () => {
    expect(connectionActionFor('connected')).toBe('disconnect');
  });
});

describe('platformShopsToOffer', () => {
  const shops = [
    { externalShopId: 'tt-1', externalShopName: 'Hoa Mai' },
    { externalShopId: 'tt-2', externalShopName: 'Hoa Mai 2' },
  ];

  it('should offer every platform shop of a first connection', () => {
    expect(platformShopsToOffer(null, shops)).toEqual(shops);
  });

  it('should offer only the previous platform shop when reconnecting', () => {
    expect(platformShopsToOffer('tt-2', shops)).toEqual([shops[1]]);
  });

  it('should offer nothing when the reconnect returns a different shop only', () => {
    expect(platformShopsToOffer('tt-9', shops)).toEqual([]);
  });
});

describe('parseConnectionNotice', () => {
  it('should return a known notice', () => {
    expect(parseConnectionNotice('connected')).toBe('connected');
  });

  it('should ignore an unknown or missing notice', () => {
    expect(parseConnectionNotice('admin-only')).toBeNull();
    expect(parseConnectionNotice(undefined)).toBeNull();
  });
});

describe('connectionStartPath', () => {
  it('should build the start path of one shop, with its id encoded', () => {
    expect(connectionStartPath('0f0c-1')).toBe(
      '/api/shops/0f0c-1/connection/start',
    );
  });
});

describe('connectionBadgeVariant (T-36)', () => {
  it('should paint a valid connection success', () => {
    expect(connectionBadgeVariant('connected')).toBe('success');
  });

  it('should paint an expired authorization warning, since it needs attention', () => {
    expect(connectionBadgeVariant('expired')).toBe('warning');
  });

  it('should paint a failed connection error', () => {
    expect(connectionBadgeVariant('error')).toBe('error');
  });

  it('should paint a disconnected or never connected shop secondary', () => {
    expect(connectionBadgeVariant('disconnected')).toBe('secondary');
    expect(connectionBadgeVariant(null)).toBe('secondary');
  });
});
