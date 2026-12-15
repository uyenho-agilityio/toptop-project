import type { ReorderReminder } from '@/utils';
import type { InventoryPaging } from './inventory';

// One item on the Products-to-reorder list (T-71, spec m3-inventory "Items to reorder").
// It carries no money figure: Users see the list without any price or cost (T-71 R5).
export type ReorderListRow = {
  skuId: string;
  name: string;
  variant: string | null;
  code: string;
  unit: string;
  /** Stock on hand, never negative (P-STK-1). */
  stock: number;
  reorderPoint: number | null;
  /** Quantity on waiting purchase records, in stock units. */
  onOrder: number;
  suggestedQuantity: number | null;
  leadTimeDays: number | null;
  supplierId: string | null;
  supplierName: string | null;
  isOutOfStock: boolean;
  reminder: ReorderReminder | null;
};

export type ReorderListPage = {
  rows: ReorderListRow[];
  /** False for a User with Inventory but not Suppliers: supplier names are left out (Q-PERM-2). */
  canSeeSuppliers: boolean;
  /** Counted items left out of the check for lack of a lead time or a level (Q-ROP-4). */
  uncheckedCount: number;
  /** The page of rows shown, and the figures of the paging footer. */
  paging: InventoryPaging;
};
