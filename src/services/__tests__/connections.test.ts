import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseConnectionShop, disconnectShop } from '../connections';
import type { ShopView } from '@/types';

// Client calls to the connection API (T-31A). Each one sends the shop id in the path.

const view: ShopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
  connection: null,
  choices: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const mockFetch = () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json(view));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('disconnectShop', () => {
  it('should POST to the disconnect path of the shop and return the shop', async () => {
    const fetchMock = mockFetch();

    await expect(disconnectShop('shop-1')).resolves.toEqual(view);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shops/shop-1/connection/disconnect',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});

describe('chooseConnectionShop', () => {
  it('should POST only the chosen platform shop id to the choose path', async () => {
    const fetchMock = mockFetch();

    await chooseConnectionShop('shop-1', 'tiktok_shop-2');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/shops/shop-1/connection/choose',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ externalShopId: 'tiktok_shop-2' }),
      }),
    );
  });
});
