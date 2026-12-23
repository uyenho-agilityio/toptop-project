// The top-selling products view (T-51): one row per inventory item (base item), in two rankings.
// A combo counts its base items. Platform SKUs with no linked listing share one row, "Chưa liên kết".
// Figures come from valid orders only (Q-ENG-4): cancelled and returned orders are left out.

export type TopProductRow = {
  key: string;
  itemId: string | null;
  itemName: string;
  quantity: number;
  revenue: number;
};

export type TopProductsPage = {
  byRevenue: TopProductRow[];
  byQuantity: TopProductRow[];
};

export type TopProductsMetric = 'revenue' | 'quantity';
