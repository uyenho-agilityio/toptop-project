import { afterEach, describe, expect, it, vi } from 'vitest';
import { getClaimList, markClaim, saveClaimWindow } from '../claims';

// Client calls to the claim list (T-143). The server checks the Sales grant and the Admin role;
// the calls send only the URL params or the body and read back the answer.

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getClaimList', () => {
  it('should send only the params that are set', async () => {
    const fetchMock = mockFetch({ rows: [] });

    await getClaimList({ tab: 'claimed', kind: 'all', q: 'CLM-1', page: 2 });

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/claims?tab=claimed&kind=all&q=CLM-1&page=2',
    );
  });
});

describe('markClaim', () => {
  it('should send the claimed flag and the note to the order route', async () => {
    const fetchMock = mockFetch({ claimed: true, changed: true });

    await markClaim('order-1', true, 'Filed in chat');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/claims/order-1');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      claimed: true,
      note: 'Filed in chat',
    });
  });
});

describe('saveClaimWindow', () => {
  it('should send the platform and the hours to the window route', async () => {
    const fetchMock = mockFetch({ tiktok_shop: 48, shopee: 24 });

    expect(await saveClaimWindow('tiktok_shop', 48)).toEqual({
      tiktok_shop: 48,
      shopee: 24,
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/claim-windows');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      platform: 'tiktok_shop',
      hours: 48,
    });
  });
});
