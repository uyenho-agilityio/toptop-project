import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSupplierAnalysis } from '../supplier-analysis';

// Client call to the supplier analysis API (T-81). The figures are worked out on the server;
// the call only passes the URL's filters and paging on, and reads the answer.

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

describe('getSupplierAnalysis', () => {
  it('should read the analysis with the URL query string on the supplier analysis route', async () => {
    const fetchMock = mockFetch({
      range: { from: '2026-12-08', to: '2026-12-14' },
    });

    const result = await getSupplierAnalysis('?period=weekly&latestPage=2');

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/supplier-analysis?period=weekly&latestPage=2',
    );
    expect(result).toEqual({ range: { from: '2026-12-08', to: '2026-12-14' } });
  });

  it('should call the route without a query string when the URL has none', async () => {
    const fetchMock = mockFetch({});

    await getSupplierAnalysis('');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/supplier-analysis');
  });
});
