import { afterEach, describe, expect, it, vi } from 'vitest';
import { assignSerials, lookupSerial } from '../serials';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const ORDER_LINE_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000010';
const SKU_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000011';

describe('lookupSerial', () => {
  it('should ask the lookup API with the serial in the query', async () => {
    const fetchMock = mockFetch(Response.json({ serial: '860000000001' }));

    await lookupSerial('860000000001');

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/serials/lookup?serial=860000000001');
  });

  it('should return the lookup result', async () => {
    mockFetch(Response.json({ serial: '860000000001', status: 'sold' }));

    const found = await lookupSerial('860000000001');

    expect(found).toEqual({ serial: '860000000001', status: 'sold' });
  });

  it('should refuse with the status and the server message when the serial is not found', async () => {
    mockFetch(
      Response.json(
        { error: 'Serial not found in this Business' },
        { status: 404 },
      ),
    );

    await expect(lookupSerial('999')).rejects.toMatchObject({
      status: 404,
      body: { error: 'Serial not found in this Business' },
    });
  });
});

describe('assignSerials', () => {
  it('should post the sku and serials to the order line', async () => {
    const fetchMock = mockFetch(
      Response.json({ id: ORDER_LINE_ID, assigned: 1 }),
    );

    await assignSerials(ORDER_LINE_ID, {
      skuId: SKU_ID,
      serials: ['860000000001'],
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/order-lines/${ORDER_LINE_ID}/serials`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      skuId: SKU_ID,
      serials: ['860000000001'],
    });
  });
});
