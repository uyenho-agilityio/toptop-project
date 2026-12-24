import type { ClaimListPage, ClaimWindows } from '@/types';
import type { ClaimListSearch } from '@/schemas';
import { httpClient } from './httpClient';

// Client calls of the claim list (T-143). The server checks the Sales grant and the Admin role.

const toQuery = (query: Partial<ClaimListSearch>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
};

export const getClaimList = (query: Partial<ClaimListSearch>) =>
  httpClient.get<ClaimListPage>(`/api/claims?${toQuery(query)}`);

export const markClaim = (orderId: string, claimed: boolean, note?: string) =>
  httpClient.put<{ claimed: boolean; changed: boolean }>(
    `/api/claims/${orderId}`,
    {
      claimed,
      note,
    },
  );

export const getClaimWindows = () =>
  httpClient.get<ClaimWindows>('/api/claim-windows');

export const saveClaimWindow = (platform: string, hours: number) =>
  httpClient.put<ClaimWindows>('/api/claim-windows', { platform, hours });
