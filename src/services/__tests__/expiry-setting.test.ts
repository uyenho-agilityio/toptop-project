import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getExpirySetting,
  getExpirySummary,
  setExpirySetting,
} from '../expiry-setting';

// Client calls to the expiry warning window (T-68). The window is checked on the server; the
// call sends the day count and reads back the saved one.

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

describe('getExpirySetting', () => {
  it('should read the warning window from the expiry setting route', async () => {
    const fetchMock = mockFetch({ warnDays: 30 });

    expect(await getExpirySetting()).toEqual({ warnDays: 30 });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/expiry-setting');
  });
});

describe('setExpirySetting', () => {
  it('should send the chosen day count with PUT and return the saved window', async () => {
    const fetchMock = mockFetch({ warnDays: 45 });

    expect(await setExpirySetting(45)).toEqual({ warnDays: 45 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/expiry-setting');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ warnDays: 45 });
  });
});

describe('getExpirySummary', () => {
  it('should read how many items have lots expiring soon', async () => {
    const fetchMock = mockFetch({ expiringItems: 2, warnDays: 30 });

    expect(await getExpirySummary()).toEqual({
      expiringItems: 2,
      warnDays: 30,
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/expiry-setting/summary');
  });
});
