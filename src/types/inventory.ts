import type { InventoryItemStatus, TrackingMode } from '@/constants';

// One row of the Inventory list (T-64). Purchase money never appears here (Q-PERM-1).
// `stock`, `mainSupplierName` and `openingStockEntered` are filled once the stock
// ledger (T-72) and the suppliers (T-76) exist; until then they are null or false and
// the screen says "Not available yet".
export type InventoryItemView = {
  /** The inventory item (sku) id. */
  id: string;
  productId: string;
  name: string;
  /** The variant values joined for display; null when the item has no variant. */
  variant: string | null;
  code: string;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  /** Selling price in whole VND; null when the Admin has not entered one. */
  sellingPrice: number | null;
  mainSupplierName: string | null;
  /** Shown stock (never negative); null until the Admin enters the opening stock (T-72). */
  stock: number | null;
  /** Amount sold beyond stock, shown as a warning (P-STK-1); absent means none. */
  beyondStock?: number;
  /** The manual reorder level; null when none is set. */
  reorderLevel: number | null;
  status: InventoryItemStatus;
  openingStockEntered: boolean;
  // Configuration attributes (T-66).
  trackingMode: TrackingMode;
  /** The product's variant dimension names, in order (up to 3). */
  optionNames: string[];
  /** This item's variant values, in the order of optionNames. */
  optionValues: string[];
  /** The purchase unit and its factor to the stock unit; null when none is set. */
  purchaseUnit: { name: string; factor: number } | null;
  /** Own lead time in days; null means the main supplier's applies. */
  leadTimeDays: number | null;
  safetyStock: number;
  /** True when the item holds stock in a lot that expires within the warning window or has expired (T-68). */
  hasExpiringLot: boolean;
};

export type InventoryCategoryOption = { id: string; name: string };

// The filters of the Inventory list, read from the URL (T-64). `category` is a
// category id, or `none` for items without one.
export type InventoryListFilter = {
  q?: string;
  category?: string;
  status?: 'active' | 'inactive';
  pending?: boolean;
  noStock?: boolean;
  /** Only the items sold beyond their stock (T-74, P-STK-1). */
  beyond?: boolean;
  /** The page shown, from 1, and the rows per page (T-74 review). */
  page?: number;
  pageSize?: number;
};

// The paging of the Inventory table: the rows of this page and where they sit in the list.
// The page asked for: the page from 1 and the rows per page (list-pagination rule).
export type PageRequest = { page: number; pageSize: number };

export type InventoryPaging = {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
  /** First and last row shown, counted from 1; both 0 when the list is empty. */
  from: number;
  to: number;
};

export type InventoryListPage = {
  items: InventoryItemView[];
  paging: InventoryPaging;
  categories: InventoryCategoryOption[];
  /** False when no item of the Business has a category and no category filter is set: the column and the filter are then hidden. */
  hasCategories: boolean;
  /** False when no product of the Business has a variant name: the variant column is then hidden. */
  hasVariants: boolean;
};

// A lot of a lot-tracked item and the quantity it holds (T-67).
export type StockLotView = {
  id: string;
  lotCode: string;
  expiresOn: string;
  manufacturedOn: string | null;
  quantity: number;
};
