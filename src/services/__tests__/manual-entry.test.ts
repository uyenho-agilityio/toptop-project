import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { createManualEntry, updateManualOrder } from '../manual-entry';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const SHOP_ID = '0f0c2c3e-6a4b-4a57-9d2e-1f6f3a2b9c11';

const adSpendInput = {
  recordType: 'ad_spend' as const,
  shopId: SHOP_ID,
  entry: {
    spendDate: '2026-12-02',
    campaignId: '',
    campaignName: 'Flash sale',
    spend: '1.200.000',
    impressions: '',
    clicks: '',
    attributedRevenue: '',
  },
};

describe('createManualEntry', () => {
  it('should post the entry as the text the form holds, to the manual entry API', async () => {
    const saved = { id: 'row-1', recordType: 'ad_spend', shopId: SHOP_ID };
    const fetchMock = mockFetch(Response.json(saved, { status: 201 }));

    await expect(createManualEntry(adSpendInput)).resolves.toEqual(saved);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/manual-entries');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(adSpendInput);
  });

  it('should reject with the HTTP status when the server refuses a duplicate (409)', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(createManualEntry(adSpendInput)).rejects.toMatchObject({
      status: 409,
    });
    await expect(createManualEntry(adSpendInput)).rejects.toBeInstanceOf(
      HttpError,
    );
  });
});

describe('updateManualOrder', () => {
  const ORDER_ID = '7d1b0f5e-2c3a-4b8e-9f10-5a6b7c8d9e01';

  it('should patch the status and outcome of a hand-entered order to the manual order API', async () => {
    const saved = { id: ORDER_ID, outcome: 'buyer_cancel' };
    const fetchMock = mockFetch(Response.json(saved));

    await expect(
      updateManualOrder(ORDER_ID, {
        status: 'cancelled',
        outcome: 'buyer_cancel',
      }),
    ).resolves.toEqual(saved);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/manual-orders/${ORDER_ID}`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({
      status: 'cancelled',
      outcome: 'buyer_cancel',
    });
  });

  it('should reject with 409 when the order came from a file and cannot be changed here', async () => {
    mockFetch(new Response('{}', { status: 409 }));

    await expect(
      updateManualOrder(ORDER_ID, { status: 'to_ship' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
