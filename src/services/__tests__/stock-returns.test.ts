import { afterEach, describe, expect, it, vi } from 'vitest';
import { listStockReturns, resolveStockReturn } from '../stock-returns';

// Client calls to the returns awaiting receipt API (T-73). The rules are on the server;
// these calls only send the choice and read the answer.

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

describe('listStockReturns', () => {
  it('should read the returns waiting for receipt', async () => {
    const fetchMock = mockFetch({ returns: [] });

    await listStockReturns();

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/stock-returns?page=1&pageSize=15',
    );
  });
});

describe('resolveStockReturn', () => {
  it('should send the Admin choice for one return', async () => {
    const fetchMock = mockFetch({ id: 'return-1', state: 'damaged' });

    await resolveStockReturn('return-1', {
      choice: 'damaged',
      reasonCode: 'expired',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/stock-returns/return-1');
    expect(JSON.parse(init.body)).toEqual({
      choice: 'damaged',
      reasonCode: 'expired',
    });
  });
});
