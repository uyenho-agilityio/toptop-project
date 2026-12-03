import type { CreateShopInput, UpdateShopInput } from '@/schemas';
import type { ShopView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the shop API (T-30). The API answers Admin only.
export const listShops = async () =>
  (await httpClient.get<{ shops: ShopView[] }>('/api/shops')).shops;

export const createShop = (input: CreateShopInput) =>
  httpClient.post<ShopView>('/api/shops', input);

export const updateShop = (shopId: string, input: UpdateShopInput) =>
  httpClient.patch<ShopView>(`/api/shops/${encodeURIComponent(shopId)}`, input);
