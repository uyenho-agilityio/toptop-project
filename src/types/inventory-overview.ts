import type { SlowMovingWindowDays } from '@/constants';

// The figures the Inventory overview shows (T-74, spec m3-inventory). Counts are whole
// numbers; `stockValue` is whole VND and null when the viewer may not see it (Q-PERM-1).
export type InventorySummary = {
  products: number;
  items: number;
  quantity: number;
  lowStock: number;
  outOfStock: number;
  slowMoving: number;
  beyondStockItems: number;
  notCounted: number;
  stockValue: number | null;
};

// An active item whose opening stock was never entered (Q-STK-7), for the bulk entry.
export type OpeningStockItem = {
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
};

export type InventoryOverview = {
  windowDays: SlowMovingWindowDays;
  summary: InventorySummary;
  notCountedItems: OpeningStockItem[];
};

// What a bulk entry of opening stock did: items counted now, and items skipped because their
// opening stock was already entered (Q-STK-7).
export type BulkOpeningCountResult = {
  posted: number;
  skipped: number;
};
