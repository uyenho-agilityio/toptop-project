import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPayables } from '../payables';

// Client call to the payables API (T-80). The figures are worked out on the server; the call
// only reads them.

const mockFetch = (body: unknown, status = 200) => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const figures = {
  owed: { amount: 500000, count: 1 },
  dueSoon: { amount: 0, count: 0 },
  overdue: { amount: 0, count: 0 },
};

describe('getPayables', () => {
  it('should read the payables figures from the payables route', async () => {
    const fetchMock = mockFetch(figures);

    const result = await getPayables();

    expect(fetchMock.mock.calls[0][0]).toBe('/api/payables');
    expect(result).toEqual(figures);
  });
});
