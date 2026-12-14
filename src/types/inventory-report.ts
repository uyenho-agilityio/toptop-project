import type { StockAge } from '@/utils';
import type { StockMovementType } from '@/constants';

// The stock-age report (T-75, spec m3-inventory Q-ANL-2): one row per active item that still
// holds stock, and the totals of all rows. Counts are whole stock units.
export type StockAgeRow = {
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
  age: StockAge;
};

export type InventoryStockAge = {
  rows: StockAgeRow[];
  totals: StockAge;
};

// The sections that list items (the low, out and slow-moving reports, T-75 AC1, AC2).
export type StockListSection = 'low' | 'out' | 'slow';

// One row of a stock list: the item and the figures that put it on the list.
export type StockListRow = {
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
  stock: number;
  reorderPoint: number | null;
  lastSaleDate: string | null;
};

// The movement history filters (T-75 AC4); `page` starts at 1.
export type MovementFilter = {
  type?: StockMovementType;
  from?: string;
  to?: string;
  q?: string;
  page: number;
};

// One movement of the history, with the item it belongs to.
export type MovementRow = {
  id: string;
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
  movementType: StockMovementType;
  quantity: number;
  reasonCode: string | null;
  note: string | null;
  effectiveDate: string;
};

export type MovementPage = {
  rows: MovementRow[];
  total: number;
  page: number;
  pageSize: number;
};
