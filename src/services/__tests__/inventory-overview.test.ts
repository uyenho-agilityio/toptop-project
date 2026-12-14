import { afterEach, describe, expect, it, vi } from 'vitest';
import { postBulkOpeningCount } from '../inventory-overview';

// Client call to the bulk entry of opening stock (T-74). The rules run on the server.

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

describe('postBulkOpeningCount', () => {
  it('should send the lines to the bulk count route and read how many were posted', async () => {
    const fetchMock = mockFetch({ posted: 2, skipped: 1 });
    const lines = [
      { skuId: 'sku-1', quantity: 4 },
      { skuId: 'sku-2', quantity: 0 },
    ];

    const result = await postBulkOpeningCount({ lines });

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/inventory-overview/bulk-count',
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ lines }),
    });
    expect(result).toEqual({ posted: 2, skipped: 1 });
  });
});
