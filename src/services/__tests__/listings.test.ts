import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeListingLink, confirmListings } from '../listings';

// Client calls to the platform link API (T-65). The calls go through httpClient, so a
// refused answer raises the same error the other services raise.

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const LISTING_ID = '11111111-1111-4111-8111-111111111111';
const SKU_ID = '22222222-2222-4222-8222-222222222222';

describe('confirmListings', () => {
  it('should post the confirmation to the listing confirm API', async () => {
    const fetchMock = mockFetch(Response.json({ ok: true }));
    const input = {
      action: 'single' as const,
      listingIds: [LISTING_ID],
      components: [],
      unit: 'cai',
    };

    await confirmListings(input);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/listings/confirm',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }),
    );
  });
});

describe('changeListingLink', () => {
  it('should patch the new lines of one listing', async () => {
    const fetchMock = mockFetch(Response.json({ ok: true }));
    const components = [{ skuId: SKU_ID, quantity: 2 }];

    await changeListingLink(LISTING_ID, components);

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/listings/${LISTING_ID}`,
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ components }),
      }),
    );
  });
});
