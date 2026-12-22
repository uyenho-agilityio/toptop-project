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

// The create action (Q-MAP-4): the preview counts, then the run (Admin only).
export type CreateItemsPreview = {
  pending: number;
  toDraft: number;
  toLink: number;
  waitForBase: number;
  comboKept: number;
  linked: number;
};

export const previewCreateItems = () =>
  httpClient.get<CreateItemsPreview>('/api/listings/create-items');

export const createItems = () =>
  httpClient.post<{ created: number; linked: number }>(
    '/api/listings/create-items',
  );

// The export of the items or the platform products (Q-TPL-3): the rows, Admin only.
export type ExportRows = Record<string, string>[];

export const exportListings = (kind: 'items' | 'platform') =>
  httpClient.get<{ rows: ExportRows }>(
    `/api/listings/export?kind=${encodeURIComponent(kind)}`,
  );
