import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { createShop, listShops, updateShop } from '../shops';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const shopView = {
  id: 'shop-1',
  name: 'Hoa Mai TikTok',
  platform: 'tiktok_shop',
  status: 'active',
  createdAt: '2026-12-03T10:00:00.000Z',
};

describe('listShops', () => {
  it('should read the shops of the Business from the shops API', async () => {
    const fetchMock = mockFetch(Response.json({ shops: [shopView] }));

    await expect(listShops()).resolves.toEqual([shopView]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops');
    expect(init.method).toBe('GET');
  });

  it('should fail with the HTTP status when the API refuses (403 for a User)', async () => {
    mockFetch(new Response('{}', { status: 403 }));

    await expect(listShops()).rejects.toBeInstanceOf(HttpError);
  });
});

describe('createShop', () => {
  it('should send the name and platform to the shops API and return the new shop', async () => {
    const fetchMock = mockFetch(Response.json(shopView, { status: 201 }));

    await expect(
      createShop({ name: 'Hoa Mai TikTok', platform: 'tiktok_shop' }),
    ).resolves.toEqual(shopView);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      name: 'Hoa Mai TikTok',
      platform: 'tiktok_shop',
    });
  });

  it('should fail with 409 when the name is already used in the Business', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(
      createShop({ name: 'Hoa Mai TikTok', platform: 'tiktok_shop' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('updateShop', () => {
  it('should send only the change to the shop through PATCH', async () => {
    const fetchMock = mockFetch(
      Response.json({ ...shopView, status: 'inactive' }),
    );

    await updateShop('shop-1', { status: 'inactive' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/shops/shop-1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ status: 'inactive' });
  });
});
