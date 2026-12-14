import { afterEach, describe, expect, it, vi } from 'vitest';
import { listLots, splitStockIntoLots } from '../lots';

// Client call to split the stock on hand of an item into lots (T-67). The lots must add up
// to the stock on hand; the server checks that, this call only sends the lots.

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

describe('splitStockIntoLots', () => {
  it('should post the lots of one item to its lot API', async () => {
    const fetchMock = mockFetch([
      { id: 'lot-1', lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 4 },
    ]);
    const lots = [{ lotCode: 'LOT-A', expiresOn: '2027-06-30', quantity: 4 }];

    const saved = await splitStockIntoLots('sku-1', lots);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/inventory-items/sku-1/lots');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ lots });
    expect(saved[0].lotCode).toBe('LOT-A');
  });
});

describe('listLots', () => {
  it('should read the lots of an item from its lot route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await listLots('sku-1');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/inventory-items/sku-1/lots');
    vi.unstubAllGlobals();
  });
});
