import type { InventorySummary } from '@/types';

// The Inventory overview figures (T-74, spec m3-inventory). Pure: the server reads the items
// and passes them in. Only active items count. Stock is the shown figure (never negative).

export type OverviewItem = {
  productId: string;
  status: 'draft' | 'active' | 'inactive';
  /** True once the opening stock is entered (Q-STK-7). */
  counted: boolean;
  /** Shown stock, never negative (P-STK-1). */
  stock: number;
  /** Amount sold beyond stock; the item then counts as 0. */
  beyondStock: number;
  /** The effective reorder point (manual level or calculated); null when not known. */
  reorderPoint: number | null;
  /** Vietnam day of the last sale, `yyyy-mm-dd`; null when never sold. */
  lastSaleDate: string | null;
  /** Stock value in VND (sku.stock_value). */
  stockValue: number;
};

// `slowBefore` is the first day that is NOT slow: an item last sold before it is slow-moving.
export const summarizeInventory = (
  items: readonly OverviewItem[],
  slowBefore: string,
  canSeeValue: boolean,
): InventorySummary => {
  const active = items.filter(item => item.status === 'active');
  const counted = active.filter(item => item.counted);
  const products = new Set(active.map(item => item.productId)).size;
  const quantity = counted.reduce((sum, item) => sum + item.stock, 0);
  const lowStock = counted.filter(
    item =>
      item.stock > 0 &&
      item.reorderPoint !== null &&
      item.stock <= item.reorderPoint,
  ).length;
  const outOfStock = counted.filter(item => item.stock === 0).length;
  const slowMoving = counted.filter(
    item =>
      item.stock > 0 &&
      (item.lastSaleDate === null || item.lastSaleDate < slowBefore),
  ).length;
  const beyondStockItems = active.filter(item => item.beyondStock > 0).length;
  const stockValue = canSeeValue
    ? active.reduce(
        (sum, item) => sum + (item.beyondStock > 0 ? 0 : item.stockValue),
        0,
      )
    : null;

  return {
    products,
    items: active.length,
    quantity,
    lowStock,
    outOfStock,
    slowMoving,
    beyondStockItems,
    notCounted: active.length - counted.length,
    stockValue,
  };
};
