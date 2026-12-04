// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MOCK_REFRESH_TOKEN_MS,
  MOCK_SHORT_TOKEN_MS,
  MOCK_STANDARD_TOKEN_MS,
} from '@/constants';
import { adapterFor } from '../index';
import { createMockAdapter, mockCode } from '../mock';
import { PlatformError } from '../types';

// The mock platform (T-31A, Q-CON-1 `mock` mode): no network, no real seller.

const NOW = new Date('2026-12-04T10:00:00.000Z');
const adapter = createMockAdapter('tiktok_shop');

describe('mock platform exchangeCode', () => {
  it('should return one platform shop and tokens with the standard lifetime', async () => {
    const result = await adapter.exchangeCode(
      mockCode({ shops: 1, lifetime: 'standard' }),
      NOW,
    );

    expect(result.shops).toEqual([
      { externalShopId: 'tiktok_shop-1', externalShopName: 'Mock shop 1' },
    ]);
    expect(result.tokens.accessTokenExpiresAt.getTime()).toBe(
      NOW.getTime() + MOCK_STANDARD_TOKEN_MS,
    );
    expect(result.tokens.refreshTokenExpiresAt.getTime()).toBe(
      NOW.getTime() + MOCK_REFRESH_TOKEN_MS,
    );
  });

  it('should return a token that expires in one minute when asked for a short lifetime', async () => {
    const result = await adapter.exchangeCode(
      mockCode({ shops: 1, lifetime: 'short' }),
      NOW,
    );
    expect(result.tokens.accessTokenExpiresAt.getTime()).toBe(
      NOW.getTime() + MOCK_SHORT_TOKEN_MS,
    );
  });

  it('should return several platform shops when asked', async () => {
    const result = await adapter.exchangeCode(
      mockCode({ shops: 2, lifetime: 'standard' }),
      NOW,
    );
    expect(result.shops.map(shop => shop.externalShopId)).toEqual([
      'tiktok_shop-1',
      'tiktok_shop-2',
    ]);
  });

  it('should refuse a code it did not issue', async () => {
    await expect(
      adapter.exchangeCode('not-a-mock-code', NOW),
    ).rejects.toMatchObject({ kind: 'invalid_code' });
  });

  it('should issue a different access token each time', async () => {
    const code = mockCode({ shops: 1, lifetime: 'standard' });
    const first = await adapter.exchangeCode(code, NOW);
    const second = await adapter.exchangeCode(code, NOW);
    expect(first.tokens.accessToken).not.toBe(second.tokens.accessToken);
  });
});

describe('mock platform refresh and revoke', () => {
  it('should renew the access token and keep the lifetime of the refresh token', async () => {
    const { tokens } = await adapter.exchangeCode(
      mockCode({ shops: 1, lifetime: 'standard' }),
      NOW,
    );
    const later = new Date(NOW.getTime() + 60_000);
    const renewed = await adapter.refresh(tokens.refreshToken, later);

    expect(renewed.accessToken).not.toBe(tokens.accessToken);
    expect(renewed.accessTokenExpiresAt.getTime()).toBe(
      later.getTime() + MOCK_STANDARD_TOKEN_MS,
    );
  });

  it('should refuse to renew a token it did not issue', async () => {
    await expect(adapter.refresh('someone-else', NOW)).rejects.toBeInstanceOf(
      PlatformError,
    );
  });

  it('should revoke a token it issued', async () => {
    const { tokens } = await adapter.exchangeCode(
      mockCode({ shops: 1, lifetime: 'standard' }),
      NOW,
    );
    await expect(adapter.revoke(tokens.refreshToken)).resolves.toBeUndefined();
  });
});

describe('adapterFor', () => {
  it('should return no adapter when the connection mode is off', () => {
    expect(adapterFor('tiktok_shop', 'off')).toBeNull();
  });

  it('should return the mock adapter for TikTok Shop in mock mode', () => {
    expect(adapterFor('tiktok_shop', 'mock')?.platform).toBe('tiktok_shop');
  });

  it('should return the mock adapter for Shopee in mock mode (T-32A)', () => {
    expect(adapterFor('shopee', 'mock')?.platform).toBe('shopee');
  });

  it('should return no adapter for Shopee when the connection mode is off (T-32A)', () => {
    expect(adapterFor('shopee', 'off')).toBeNull();
  });
});

describe('mock platform for Shopee (T-32A)', () => {
  const shopeeAdapter = createMockAdapter('shopee');

  it('should return one Shopee platform shop with its tokens in mock mode', async () => {
    const result = await shopeeAdapter.exchangeCode(
      mockCode({ shops: 1, lifetime: 'standard' }),
      NOW,
    );

    expect(result.shops).toEqual([
      { externalShopId: 'shopee-1', externalShopName: 'Mock shop 1' },
    ]);
    expect(result.tokens.accessToken.startsWith('mock-access-')).toBe(true);
  });

  it('should refuse a code that the mock platform did not issue (T-32A)', async () => {
    await expect(
      shopeeAdapter.exchangeCode('not-a-mock-code', NOW),
    ).rejects.toBeInstanceOf(PlatformError);
  });
});

describe('mockCode', () => {
  it('should carry no secret: it is only a description of the answer', () => {
    expect(mockCode({ shops: 1, lifetime: 'short' })).not.toMatch(
      /token|secret/i,
    );
  });
});
