import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../httpClient';
import { createManualEntry } from '../manual-entry';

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
