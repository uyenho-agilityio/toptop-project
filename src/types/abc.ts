import type { InventoryPaging } from './inventory';

// ABC product classification (T-141, spec m4-sales Q-SAL-7). Groups are by share of net revenue.
export type AbcGroup = 'A' | 'B' | 'C';

// The suggested action: A push, B discount or promote, C clear out (stock left) or stop (none).
export type AbcAction = 'push' | 'discount_or_promote' | 'stop' | 'clear_out';

// The group shares from the threshold table: A is the first `aShare`, B the next `bShare`.
export type AbcThresholds = { aShare: number; bShare: number };

// One stock item in the period: its net revenue and its stock on hand at the end of the period.
export type AbcItemInput = {
  itemId: string;
  itemName: string;
  revenue: number;
  stock: number;
};

export type AbcRow = AbcItemInput & {
  group: AbcGroup;
  action: AbcAction;
  // The share of the total revenue up to and including this item (0 to 1).
  cumulativeShare: number;
};

export type AbcClassification = {
  rows: AbcRow[];
  // Zero or negative net revenue: not in A, B or C.
  excluded: AbcItemInput[];
};

export type AbcProductsPage = {
  // The period the figures cover: the selected one, or the last 30 days when it was shorter.
  from: string;
  to: string;
  isExtended: boolean;
  rows: AbcRow[];
  // The separate list, sliced on the server for the page of the URL (list-pagination rule).
  excluded: AbcItemInput[];
  excludedPaging: InventoryPaging;
};
