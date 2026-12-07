import { afterEach, describe, expect, it, vi } from 'vitest';
import { importOrders, previewOrders } from '../import';
import { HttpError } from '../httpClient';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const SHOP_ID = '0f0c2c3e-6a4b-4a57-9d2e-1f6f3a2b9c11';

const body = {
  shopId: SHOP_ID,
  fileName: 'orders.csv',
  fileSize: 120,
  text: 'Order ID,Quantity\nFAKE-1,2',
};

describe('importOrders', () => {
  it('should post the file to the import API and return the counts', async () => {
    const saved = {
      batchId: 'batch-1',
      counts: { total: 1, new: 1, updated: 0, unchanged: 0, notInFile: 0 },
    };
    const fetchMock = mockFetch(Response.json(saved, { status: 201 }));

    await expect(importOrders(body)).resolves.toEqual(saved);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/imports');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(body);
  });

  it('should reject with the row problems the server lists when it refuses the file', async () => {
    const problems = [
      { row: 3, column: 'Order Status', reason: 'invalidStatus' },
    ];
    mockFetch(Response.json({ error: 'refused', problems }, { status: 422 }));

    await expect(importOrders(body)).rejects.toMatchObject({
      status: 422,
      body: { problems },
    });
    await expect(importOrders(body)).rejects.toBeInstanceOf(HttpError);
  });
});

describe('previewOrders', () => {
  it('should post the file to the preview API and return its counts and rows', async () => {
    const preview = {
      counts: { total: 1, new: 1, updated: 0, unchanged: 0, notInFile: 0 },
      rows: [{ row: 3, platformOrderId: 'FAKE-1', sku: '9', change: 'new' }],
    };
    const fetchMock = mockFetch(Response.json(preview, { status: 200 }));

    await expect(previewOrders(body)).resolves.toEqual(preview);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/imports/preview');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(body);
  });
});
