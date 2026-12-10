import type { ConfirmListingsInput, ListingComponentInput } from '@/schemas';
import { httpClient } from './httpClient';

// Client calls to the platform link API (T-65). Writes are Admin only; the list itself is
// read on the server with the page.
export const confirmListings = (input: ConfirmListingsInput) =>
  httpClient.post<{ ok: true }>('/api/listings/confirm', input);

export const changeListingLink = (
  listingId: string,
  components: ListingComponentInput[],
) =>
  httpClient.patch<{ ok: true }>(
    `/api/listings/${encodeURIComponent(listingId)}`,
    { components },
  );
