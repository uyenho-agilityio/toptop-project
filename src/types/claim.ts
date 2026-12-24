import type { ClaimKind, ClaimTab, ShopPlatformCode } from '@/constants';

// One order in the claim list (T-143, spec Q-CLM-1). Times are ISO strings. The deadline is an
// estimate (Q-CLM-2), so every row says so. The net shipping loss is empty until the settlement
// import exists (T-145): the UI shows "not available yet".
export type ClaimRow = {
  orderId: string;
  platformOrderId: string;
  platform: ShopPlatformCode;
  shopName: string;
  kind: Exclude<ClaimKind, 'all'>;
  paymentMethod: string | null;
  value: number;
  reason: string | null;
  startAt: string;
  deadline: string;
  hoursLeft: number;
  overdue: boolean;
  estimate: true;
  claimed: boolean;
  claimedAt: string | null;
  netShippingLoss: null;
  /** The SKU of the first line of the order. */
  sku: string | null;
  /** True when the start is the order time, not the file's Cancelled Time. */
  startFromOrderTime: boolean;
};

// One page of the claim list, with the count of each tab for the same filters.
export type ClaimListPage = {
  rows: ClaimRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ClaimTab, number>;
};

// The Response window of each platform, in hours (T-143, Q-CLM-2).
export type ClaimWindows = Record<ShopPlatformCode, number>;
