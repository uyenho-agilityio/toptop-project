import type { ShopView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the platform connection API (T-31A). The API answers Admin only.
// Connecting itself is a link to the start route, so it needs no call here.

export const disconnectShop = (shopId: string) =>
  httpClient.post<ShopView>(
    `/api/shops/${encodeURIComponent(shopId)}/connection/disconnect`,
  );

export const chooseConnectionShop = (shopId: string, externalShopId: string) =>
  httpClient.post<ShopView>(
    `/api/shops/${encodeURIComponent(shopId)}/connection/choose`,
    { externalShopId },
  );
