import type { ShopPlatformCode, ShopStatus } from '@/constants';
import type { PlatformShopChoice, ShopConnectionView } from './connection';

// A shop as the Shops page and the API show it. The connection is read from its
// own record (`platform_connection`); the shop row itself holds no connection data.
export type ShopView = {
  id: string;
  name: string;
  platform: ShopPlatformCode;
  status: ShopStatus;
  createdAt: string;
  connection: ShopConnectionView | null;
  // Platform shops waiting for the Admin to pick one (Q-CON-5); empty otherwise.
  choices: PlatformShopChoice[];
};
