import type { InventoryPaging } from './inventory';

// The growth and margin matrix (T-142, spec m4-sales Q-SAL-8). A null figure means not known yet.

export type MatrixThresholds = { marginTarget: number };

export type MatrixQuadrant = 'star' | 'cash_cow' | 'question_mark' | 'review';

// The current period figures of one item, read from the Platforms tab read (T-50).
export type MatrixItemFigures = {
  itemId: string | null;
  itemName: string;
  revenue: number;
  costOfGoods: number | null;
  margin: number | null;
};

export type MatrixPreviousRevenue = { itemId: string | null; revenue: number };

export type MatrixDot = {
  itemId: string | null;
  itemName: string;
  revenue: number;
  growth: number;
  margin: number;
  quadrant: MatrixQuadrant;
};

export type MatrixExclusionReason =
  'no_sales' | 'unlinked' | 'no_cost' | 'cost_incomplete' | 'no_previous_sales';

export type MatrixExcluded = {
  itemId: string | null;
  itemName: string;
  reason: MatrixExclusionReason;
};

export type MatrixClassification = {
  dots: MatrixDot[];
  excluded: MatrixExcluded[];
};

// The page the matrix shows: the dots, and the items not plotted for the current page of the list.
export type GrowthMatrixPage = {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  marginTarget: number;
  dots: MatrixDot[];
  excluded: MatrixExcluded[];
  excludedPaging: InventoryPaging;
};
