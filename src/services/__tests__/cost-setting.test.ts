import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCostSettings, setCostSetting } from '../cost-setting';

// Client calls to the cost settings per platform (T-26). The rates are checked on the server;
// the call sends the chosen setting and reads back the saved one.

const mockFetch = (body: unknown) => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const setting = {
  platform: 'tiktok_shop',
  totalRate: 0.21,
  split: null,
  shippingPerOrder: null,
  packagingPerOrder: null,
} as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getCostSettings', () => {
  it('should read the rates from the cost settings route', async () => {
    const fetchMock = mockFetch([setting]);

    expect(await getCostSettings()).toEqual([setting]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/cost-settings');
  });
});

describe('setCostSetting', () => {
  it('should send the chosen rate with PUT and return the saved setting', async () => {
    const fetchMock = mockFetch(setting);

    expect(await setCostSetting(setting)).toEqual(setting);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/cost-settings');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual(setting);
  });
});
