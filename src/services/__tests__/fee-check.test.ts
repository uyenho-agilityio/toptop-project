import { afterEach, describe, expect, it, vi } from 'vitest';
import { getFeeCheck } from '../fee-check';

// Client call to the fee check (T-144). The server checks the finance grant and the Admin role;
// the call sends only the period and the page, and reads back the answer.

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

describe('getFeeCheck', () => {
  it('should send the period and the page to the fee check route', async () => {
    const fetchMock = mockFetch({
      from: '2026-11-10',
      to: '2026-11-16',
      rows: [],
      total: 0,
    });

    await getFeeCheck({ from: '2026-11-10', to: '2026-11-16', page: 2 });

    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/fee-check?from=2026-11-10&to=2026-11-16&page=2',
    );
  });
});
