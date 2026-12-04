import type { ShopPlatformCode, ShopStatus } from '@/constants';

// A shop as the Shops page and the API show it. Connection data is not part of it:
// a connection is its own record (spec m2-shops-connections, "Connect").
export type ShopView = {
  id: string;
  name: string;
  platform: ShopPlatformCode;
  status: ShopStatus;
  createdAt: string;
};
