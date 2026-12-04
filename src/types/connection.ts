import type { ConnectionErrorCode, ConnectionStatus } from '@/constants';

// A platform shop the Admin can pick when one authorization returns several (Q-CON-5).
export type PlatformShopChoice = {
  externalShopId: string;
  externalShopName: string;
};

// The connection of a shop as the Shops page shows it. Tokens are never part of it.
export type ShopConnectionView = {
  status: ConnectionStatus;
  externalShopId: string | null;
  externalShopName: string | null;
  connectedAt: string | null;
  lastError: ConnectionErrorCode | null;
  lastErrorAt: string | null;
};

// What a refresh run did, for the job's answer.
export type RefreshSummary = {
  checked: number;
  refreshed: number;
  expired: number;
  failed: number;
};
