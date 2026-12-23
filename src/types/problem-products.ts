import type { OrderOutcome } from '@/constants';

// Products with problems (T-53, spec m4-sales Q-SAL-9). A reason is one rule that the item breaks.
export type ProblemReason =
  'high_cancel_return' | 'sharp_drop' | 'out_of_stock' | 'nearly_out';

// The Admin-changeable rule values (thresholds table, Q-THR-1). Rates are shares: 0.1 = 10%.
export type ProblemThresholds = {
  minOrders: number;
  dropRate: number;
  returnRate: number;
  coverDays: number;
};

// The numbers of one base item over the current 30-day window and the prior one, and its stock.
// `placedNow` counts every order of the item in the window; `endedNow` the cancelled and returned
// ones; `outcomeCounts` splits those ended orders by outcome.
export type ProblemProductStats = {
  itemId: string;
  itemName: string;
  placedNow: number;
  endedNow: number;
  outcomeCounts: Partial<Record<OrderOutcome, number>>;
  revenueNow: number;
  revenuePrior: number;
  unitsNow: number;
  stock: number;
};

export type ProblemProductRow = ProblemProductStats & {
  reasons: ProblemReason[];
  // The outcome that the most ended orders carry; null when no order ended.
  mainOutcome: OrderOutcome | null;
  // Stock divided by the average units sold per day; null when nothing sold in the window.
  daysOfCover: number | null;
};

export type ProblemProductsPage = {
  rows: ProblemProductRow[];
};
