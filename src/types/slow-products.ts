// Slow-selling base items (T-52). A reason is one rule that the item breaks.
export type SlowReason = 'few_orders' | 'down' | 'long_stock';

// The Admin-changeable rule values (thresholds table, Q-THR-1). dropRate is a share: 0.3 = 30%.
export type SlowThresholds = {
  minOrders: number;
  dropRate: number;
  coverDays: number;
};

// The numbers of one base item over the current and the prior 30-day window, and its stock.
export type SlowProductStats = {
  itemId: string;
  itemName: string;
  ordersNow: number;
  revenueNow: number;
  revenuePrior: number;
  unitsNow: number;
  stock: number;
};

export type SlowProductRow = SlowProductStats & {
  reasons: SlowReason[];
  // Stock divided by the average units sold per day; null when nothing sold in the window.
  daysOfCover: number | null;
};

export type SlowProductsPage = {
  rows: SlowProductRow[];
};
