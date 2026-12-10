import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getReorderPoint,
  getReorderWindow,
  setReorderWindow,
} from '../reorder';

// Client calls to the reorder point API (T-69). The calls go to the routes the server
// answers; the figure itself is worked out on the server.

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

const figure = {
  skuId: 'sku-1',
  windowDays: 30,
  unitsSold: 90,
  averagePerDay: 3,
  leadTimeDays: 5,
  safetyStock: 4,
  calculated: 19,
  manual: false,
  value: 19,
  missing: [],
};

describe('getReorderPoint', () => {
  it('should read the reorder point of one item', async () => {
    const fetchMock = mockFetch(figure);

    const view = await getReorderPoint('sku-1');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/reorder-point/sku-1');
    expect(view.value).toBe(19);
  });
});

describe('getReorderWindow', () => {
  it('should read the Business window in days', async () => {
    const fetchMock = mockFetch({ windowDays: 30 });

    const windowDays = await getReorderWindow();

    expect(fetchMock.mock.calls[0][0]).toBe('/api/reorder-point/window');
    expect(windowDays).toBe(30);
  });
});

describe('setReorderWindow', () => {
  it('should save the window with a PUT of the day count', async () => {
    const fetchMock = mockFetch({ windowDays: 60 });

    const windowDays = await setReorderWindow(60);

    expect(fetchMock.mock.calls[0][0]).toBe('/api/reorder-point/window');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ windowDays: 60 }),
    });
    expect(windowDays).toBe(60);
  });
});
